import { describe, expect, it, vi } from "vitest";
import { addUser, db, request, signIn } from "./app-on-database.ts";

const DAY = 24 * 60 * 60 * 1000;

// What Django 5.2 makes of the session its login() creates for a user with this id and the
// password hash addUser gives. Django compresses a session when that makes it shorter.
const COMPRESSED = {
  userId: 900001,
  data: ".eJxVjEEOgjAQRe_StWk6tMyAS_ecoelMi6CmTSisjHcXEhb6dz_v5b2VD9s6-a2mxc9RXVVv9oG6_AIO8kz5oPER8r1oKXldZtaHok9a9VBiet1O9y8whTod7bYRsdzYnhrHDCiCAP1-yUVwhKNtiRljlwAtIY0pjtCJNS4hmU59vnkwN_I:1xeQWP:PiUc-wWL3ZaY17aQ9Twyyjog73tDsEsYAwU3_UtBjV0",
};
const UNCOMPRESSED = {
  userId: 900002,
  data: "eyJfYXV0aF91c2VyX2lkIjoiOTAwMDAyIiwiX2F1dGhfdXNlcl9iYWNrZW5kIjoiZGphbmdvLmNvbnRyaWIuYXV0aC5iYWNrZW5kcy5Nb2RlbEJhY2tlbmQiLCJfYXV0aF91c2VyX2hhc2giOiI5NTJjYzNiMjM5NzI0YmIxNmNjNjExOTM5Nzc0ZDE0NzZmMzU3YmI2ZDhlMTYzNzY3ZmVkZjE4YzMwNGU2NzA4In0:1xeQWP:Uo-2UBcNKbhkZQ_8gcJWDAoLTs49W0lCZHbxMRoe26g",
};

const use = (key?: string) =>
  request("/api/timers", key === undefined ? {} : { headers: { cookie: `sessionid=${key}` } });

const expiryOf = async (key: string): Promise<Date | undefined> => {
  const { rows } = await db.query("SELECT expire_date FROM django_session WHERE session_key = $1", [
    key,
  ]);
  return rows[0]?.expire_date;
};

const expectRefused = async (key: string | undefined) => {
  const res = await use(key);
  expect({ status: res.status, body: await res.text() }).toEqual({
    status: 401,
    body: '{"error":"Sign in to continue."}',
  });
};

interface Session {
  key: string;
  userId: number;
}

// Leaves the content as it was, so that only checking the signature tells.
const alterSignature = async ({ key }: Session) => {
  const { rows } = await db.query(
    "SELECT session_data FROM django_session WHERE session_key = $1",
    [key],
  );
  const [content, timestamp, signature] = rows[0].session_data.split(":");
  const altered = (signature.startsWith("A") ? "B" : "A") + signature.slice(1);
  await db.query("UPDATE django_session SET session_data = $2 WHERE session_key = $1", [
    key,
    [content, timestamp, altered].join(":"),
  ]);
};

describe("accepts only a live session (ACC-V15)", () => {
  it.each([
    ["compressed", COMPRESSED],
    ["uncompressed", UNCOMPRESSED],
  ])("one Django made, %s", async (_, { userId, data }) => {
    await addUser({ id: userId });
    const key = `django${userId}`;
    await db.query("INSERT INTO django_session VALUES ($1, $2, $3)", [
      key,
      data,
      new Date(Date.now() + DAY),
    ]);

    expect((await use(key)).status).toBe(200);
  });

  it("not a request without one", async () => {
    await expectRefused(undefined);
  });

  it.each<[string, (session: Session) => Promise<unknown>]>([
    [
      "an expired one",
      ({ key }) =>
        db.query("UPDATE django_session SET expire_date = $2 WHERE session_key = $1", [
          key,
          new Date(Date.now() - 1000),
        ]),
    ],
    ["an altered one", alterSignature],
    [
      "a deleted one",
      ({ key }) => db.query("DELETE FROM django_session WHERE session_key = $1", [key]),
    ],
    [
      "one of an inactive user",
      ({ userId }) => db.query("UPDATE auth_user SET is_active = false WHERE id = $1", [userId]),
    ],
    [
      "one from before a password change",
      ({ userId }) =>
        db.query("UPDATE auth_user SET password = $2 WHERE id = $1", [
          userId,
          "pbkdf2_sha256$1000$othersalt$49GRBkBrEmiQXBJ5UjKAPtgHeozwxRuXkV/oAPIe5Lk=",
        ]),
    ],
  ])("not %s", async (_, change) => {
    const user = await addUser();
    const key = await signIn(user.username);
    expect((await use(key)).status).toBe(200);

    await change({ key, userId: user.id });

    await expectRefused(key);
  });
});

describe("each use keeps the session alive (ACC-V16)", () => {
  it("moves the row's expiry and the cookie seven days ahead", async () => {
    const key = await signIn((await addUser()).username);
    await db.query("UPDATE django_session SET expire_date = $2 WHERE session_key = $1", [
      key,
      new Date(Date.now() + DAY),
    ]);

    const before = Date.now();
    const res = await use(key);
    const after = Date.now();

    expect(res.status).toBe(200);
    const expiry = (await expiryOf(key))!;
    expect(expiry.getTime()).toBeGreaterThanOrEqual(before + 7 * DAY);
    expect(expiry.getTime()).toBeLessThanOrEqual(after + 7 * DAY);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    const [pair, ...attributes] = cookies[0]!.split("; ");
    expect(pair).toBe(`sessionid=${key}`);
    // The order of attributes means nothing to a browser.
    expect(attributes.sort()).toEqual([
      `Expires=${expiry.toUTCString()}`,
      "HttpOnly",
      "Max-Age=604800",
      "Path=/",
      "SameSite=Lax",
    ]);
  });

  it("doesn't bring back a session deleted during the request", async () => {
    const key = await signIn((await addUser()).username);
    expect((await use(key)).status).toBe(200);

    // Until this deletion commits, the app still reads the row but has to wait to change it.
    const signOut = await db.connect();
    try {
      await signOut.query("BEGIN");
      const { rows } = await signOut.query("SELECT pg_backend_pid() AS pid");
      await signOut.query("DELETE FROM django_session WHERE session_key = $1", [key]);
      const answer = use(key);
      await vi.waitFor(async () => {
        const waiting = await db.query(
          "SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))",
          [rows[0].pid],
        );
        expect(waiting.rowCount).toBeGreaterThan(0);
      });
      await signOut.query("COMMIT");
      await answer;
    } finally {
      signOut.release(true); // Closes the connection, which also ends an open transaction.
    }

    expect(await expiryOf(key)).toBeUndefined();
    await expectRefused(key);
  });
});
