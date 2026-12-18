import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInRoutes } from "../src/sign-in.ts";

const SECRET_KEY = "not-a-secret-only-a-test-fixture";
const PASSWORD = "correct horse ñandú";
const FAILED =
  "Please enter a correct username and password. Note that both fields may be case-sensitive.";

// Made by Django 5.2's hashers from PASSWORD, except SPACED, made from "  spaced  ".
// FULL_COST has Django's own number of iterations; the others are cheap to check.
const CHEAP = "pbkdf2_sha256$1000$djangosalt$XNRYufapHQGNz68XR++xoNwggywQr6Jkcs6bqyIkN/Y=";
const FULL_COST = "pbkdf2_sha256$1000000$djangosalt$ttbQeGOfkMyvDuhwa5hN2C7YFtqVKM4uFnBk2V/D6sc=";
const SHA1 = "pbkdf2_sha1$1000$djangosalt$omxNui2P0cxBpHAVUGFTEQAdYP8=";
const SPACED = "pbkdf2_sha256$1000$djangosalt$49GRBkBrEmiQXBJ5UjKAPtgHeozwxRuXkV/oAPIe5Lk=";

interface User {
  id: number;
  password: string;
  isActive: boolean;
}

interface Session {
  sessionKey: string;
  sessionData: string;
  expireDate: Date;
}

const ana: User = { id: 42, password: CHEAP, isActive: true };

// The route over an in-memory user table, recording the sessions it saves.
const signIn = (users: Record<string, User> = { ana }) => {
  const sessions: Session[] = [];
  const app = signInRoutes({
    secretKey: SECRET_KEY,
    findUser: async (username: string) => users[username],
    saveSession: async (session: Session) => {
      sessions.push(session);
    },
  });
  const post = (body: string, headers: Record<string, string> = {}): Promise<Response> =>
    Promise.resolve(app.request("/api/session", { method: "POST", headers, body }));
  const send = (body: unknown) =>
    post(JSON.stringify(body), { "content-type": "application/json" });
  return { sessions, post, send };
};

// Failed sign-ins and faults log a line; keep it out of the test output.
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("verifies Django's password hashes (ACC-V2)", () => {
  it.each([
    ["with Django's own number of iterations", FULL_COST],
    ["with the number of iterations the hash names", CHEAP],
  ])("accepts the password and refuses another, %s", async (_, password) => {
    const { send } = signIn({ ana: { ...ana, password } });

    expect((await send({ username: "ana", password: PASSWORD })).status).toBe(200);
    expect((await send({ username: "ana", password: `${PASSWORD}!` })).status).toBe(401);
  });

  it("refuses the right password when the hash is of another algorithm", async () => {
    const { send } = signIn({ ana: { ...ana, password: SHA1 } });

    expect((await send({ username: "ana", password: PASSWORD })).status).toBe(401);
  });
});

it("encodes sessions as Django does (ACC-V3)", async () => {
  // Django 5.2's signing.dumps of the session its login() makes for this user, with the same
  // secret key, at the same moment and without compression.
  const fromDjango =
    "eyJfYXV0aF91c2VyX2lkIjoiNDIiLCJfYXV0aF91c2VyX2JhY2tlbmQiOiJkamFuZ28uY29udHJpYi5hdXRoLmJhY2tlbmRzLk1vZGVsQmFja2VuZCIsIl9hdXRoX3VzZXJfaGFzaCI6Ijk1MmNjM2IyMzk3MjRiYjE2Y2M2MTE5Mzk3NzRkMTQ3NmYzNTdiYjZkOGUxNjM3NjdmZWRmMThjMzA0ZTY3MDgifQ:1vbVSP:-ZUx6n6bzsXcI83srvUmZBSkrSrJ6pzRHT6svxYTfv8";
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-02T03:04:05.678Z") });
  const { send, sessions } = signIn();

  await send({ username: "ana", password: PASSWORD });

  expect(sessions.map((s) => s.sessionData)).toEqual([fromDjango]);
});

describe("every failed sign-in gets the same answer (ACC-V5)", () => {
  it.each([
    ["an unknown username", { username: "nobody", password: PASSWORD }],
    ["a wrong password", { username: "ana", password: "wrong" }],
    ["an inactive account", { username: "inactive", password: PASSWORD }],
    ["an unsupported hash", { username: "unsupported", password: PASSWORD }],
  ])("%s", async (_, credentials) => {
    const { send, sessions } = signIn({
      ana,
      inactive: { ...ana, isActive: false },
      unsupported: { ...ana, password: SHA1 },
    });

    const res = await send(credentials);

    expect({ status: res.status, body: await res.json() }).toEqual({
      status: 401,
      body: { error: FAILED },
    });
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(sessions).toEqual([]);
  });

  it("an unknown username still hashes once", async () => {
    const { send } = signIn({ ana: { ...ana, password: FULL_COST } });
    // Processor time of this process, so other work on the machine doesn't count.
    const cost = async (username: string) => {
      const before = process.cpuUsage();
      await send({ username, password: "wrong" });
      return process.cpuUsage(before).user;
    };
    await cost("ana"); // Warms up whatever loads on first use.

    const ratio = (await cost("nobody")) / (await cost("ana"));

    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(1.5);
  });
});

describe("keeps only a next on this instance (ACC-V6)", () => {
  it.each([
    ["/library/42/?q=a%20b&tag=x", "/library/42/?q=a%20b&tag=x"],
    ["//host", "/my/items/"],
    ["/\\host", "/my/items/"],
    ["/\t/host", "/my/items/"],
    ["https://host/", "/my/items/"],
    [undefined, "/my/items/"],
  ])("%j leads to %j", async (next, expected) => {
    const { send } = signIn();

    const res = await send({ username: "ana", password: PASSWORD, next });

    expect(await res.json()).toEqual({ next: expected });
  });
});

describe("refuses what is not a JSON sign-in (ACC-V7)", () => {
  const credentials = { username: "ana", password: PASSWORD };

  // A page on another site can send each of these without the browser asking first.
  it.each([
    "text/plain",
    "application/x-www-form-urlencoded",
    "text/plain; charset=application/json",
  ])("415 for %s", async (contentType) => {
    const { post, sessions } = signIn();

    const res = await post(JSON.stringify(credentials), { "content-type": contentType });

    expect(res.status).toBe(415);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(sessions).toEqual([]);
  });

  it.each([
    ["a body that is not JSON", "username=ana"],
    ["null", "null"],
    ["no password", JSON.stringify({ username: "ana" })],
    ["no username", JSON.stringify({ password: PASSWORD })],
    ["a username that is not a string", JSON.stringify({ ...credentials, username: ["ana"] })],
    ["a next that is not a string", JSON.stringify({ ...credentials, next: 1 })],
  ])("400 for %s", async (_, body) => {
    const { post, sessions } = signIn();

    const res = await post(body, { "content-type": "application/json" });

    expect(res.status).toBe(400);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(sessions).toEqual([]);
  });
});

it("accepts JSON that names its charset (ACC-V7)", async () => {
  const { post } = signIn();

  const res = await post(JSON.stringify({ username: "ana", password: PASSWORD }), {
    "content-type": "application/json; charset=utf-8",
  });

  expect(res.status).toBe(200);
});

it("sets Django's session cookie (ACC-V7)", async () => {
  const { send, sessions } = signIn();

  const responses = [
    await send({ username: "ana", password: PASSWORD }),
    await send({ username: "ana", password: PASSWORD }),
  ];

  expect(sessions).toHaveLength(2);
  const keys = sessions.map((s) => s.sessionKey);
  expect(keys[0]).not.toBe(keys[1]);
  responses.forEach((res, i) => {
    expect(keys[i]).toMatch(/^[a-z0-9]{32}$/);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    const [pair, ...attributes] = cookies[0]!.split("; ");
    expect(pair).toBe(`sessionid=${keys[i]}`);
    // The order of attributes means nothing to a browser.
    expect(attributes.sort()).toEqual([
      `Expires=${sessions[i]!.expireDate.toUTCString()}`,
      "HttpOnly",
      "Max-Age=604800",
      "Path=/",
      "SameSite=Lax",
    ]);
  });
});

describe("cleans the username as Django does (ACC-V11)", () => {
  it.each([
    ["surrounding spaces", "  fiona "],
    ["a compatibility character", "\uFB01ona"],
  ])("finds the user despite %s", async (_, username) => {
    const { send } = signIn({ fiona: ana });

    expect((await send({ username, password: PASSWORD })).status).toBe(200);
  });

  it("keeps spaces in the password", async () => {
    const { send } = signIn({ ana: { ...ana, password: SPACED } });

    expect((await send({ username: "ana", password: "  spaced  " })).status).toBe(200);
    expect((await send({ username: "ana", password: "spaced" })).status).toBe(401);
  });
});

it("a server fault is not a wrong password (ACC-V12)", async () => {
  const app = signInRoutes({
    secretKey: SECRET_KEY,
    findUser: async () => {
      throw new Error("connection refused");
    },
    saveSession: async () => {},
  });

  const res = await app.request("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "ana", password: PASSWORD }),
  });

  expect({ status: res.status, body: await res.json() }).toEqual({
    status: 500,
    body: { error: "Something went wrong on the server. The container log says what." },
  });
  expect(res.headers.getSetCookie()).toEqual([]);
});
