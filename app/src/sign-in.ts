// POST /api/session, writing Django's own sessions: docs/system/accounts/design.md.
import { createHash, createHmac, pbkdf2, randomInt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod";
import { causeOf } from "./cause.ts";

export interface User {
  id: number;
  password: string;
  isActive: boolean;
}

export interface NewSession {
  userId: number;
  sessionKey: string;
  sessionData: string;
  expireDate: Date;
}

interface Dependencies {
  secretKey: string;
  findUser: (username: string) => Promise<User | undefined>;
  saveSession: (session: NewSession) => Promise<void>;
}

const FAILED =
  "Please enter a correct username and password. Note that both fields may be case-sensitive.";
const SERVER_FAULT = "Something went wrong on the server. The container log says what.";

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const DEFAULT_NEXT = "/my/items/";

const Credentials = z.object({
  username: z.string(),
  password: z.string(),
  next: z.string().optional(),
});

const hash = promisify(pbkdf2);

// Costs what checking a password made by Django 5.2 costs; no password verifies against it.
const NO_USER_HASH = `pbkdf2_sha256$1000000$nobody$${Buffer.alloc(32).toString("base64")}`;

// Undefined when the stored hash is one it cannot check.
async function verifyPassword(password: string, stored: string): Promise<boolean | undefined> {
  const parts = /^pbkdf2_sha256\$([1-9]\d*)\$([^$]+)\$([^$]+)$/.exec(stored);
  if (!parts) return undefined;
  const [, iterations, salt = "", digest = ""] = parts;
  const expected = Buffer.from(digest, "base64");
  const actual = await hash(password, salt, Number(iterations), 32, "sha256");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Only what precedes the first "$": a stored value without one could be all secret.
function algorithmOf(stored: string): string {
  return /^(\w+)\$/.exec(stored)?.[1] ?? "unknown";
}

// Django's salted_hmac with SHA-256.
function saltedHmac(salt: string, value: string, secretKey: string) {
  const key = createHash("sha256")
    .update(salt + secretKey)
    .digest();
  return createHmac("sha256", key).update(value);
}

function base62(value: number): string {
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let encoded = "";
  for (let rest = value; rest > 0; rest = Math.floor(rest / 62)) {
    encoded = digits.charAt(rest % 62) + encoded;
  }
  return encoded;
}

// What Django's signing.dumps makes of the session its login() creates, uncompressed.
function encodeSession(user: User, secretKey: string, now: Date): string {
  const session = JSON.stringify({
    _auth_user_id: String(user.id),
    _auth_user_backend: "django.contrib.auth.backends.ModelBackend",
    _auth_user_hash: saltedHmac(
      "django.contrib.auth.models.AbstractBaseUser.get_session_auth_hash",
      user.password,
      secretKey,
    ).digest("hex"),
  });
  const timestamp = base62(Math.floor(now.getTime() / 1000));
  const value = `${Buffer.from(session).toString("base64url")}:${timestamp}`;
  const salt = "django.contrib.sessions.SessionStoresigner";
  return `${value}:${saltedHmac(salt, value, secretKey).digest("base64url")}`;
}

function newSessionKey(): string {
  const characters = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 32 }, () => characters.charAt(randomInt(36))).join("");
}

// Parsed as a browser would: a list of bad prefixes misses what browsers drop, such as tabs.
function nextOnThisInstance(next: string | undefined): string {
  const here = "http://this-instance.invalid";
  return next?.startsWith("/") && URL.parse(next, here)?.origin === here ? next : DEFAULT_NEXT;
}

export function signInRoutes({ secretKey, findUser, saveSession }: Dependencies): Hono {
  const app = new Hono();

  app.onError((error, c) => {
    console.error(`Sign-in failed on the server: ${causeOf(error)}`);
    return c.json({ error: SERVER_FAULT }, 500);
  });

  app.post("/api/session", async (c) => {
    // Any other type could come from another site's page without a preflight (ACC-3).
    const mediaType = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (mediaType !== "application/json") {
      return c.json({ error: "Send the sign-in as application/json." }, 415);
    }
    const body = Credentials.safeParse(await c.req.json().catch(() => undefined));
    if (!body.success) {
      return c.json({ error: "Send a username and a password, both as text." }, 400);
    }

    const { password, next } = body.data;
    const username = body.data.username.trim().normalize("NFKC");
    // PostgreSQL text cannot hold a NUL, so no user has one and the lookup would fail.
    const user = username.includes("\0") ? undefined : await findUser(username);
    const verified = await verifyPassword(password, user?.password ?? NO_USER_HASH);
    if (user && verified === undefined) {
      console.error(
        `Sign-in refused: user ${user.id} has a password hash of algorithm ${algorithmOf(user.password)}; signing in once through /login/ rewrites it`,
      );
    }
    if (!user?.isActive || !verified) return c.json({ error: FAILED }, 401);

    const now = new Date();
    const expireDate = new Date(now.getTime() + SESSION_SECONDS * 1000);
    const sessionKey = newSessionKey();
    await saveSession({
      userId: user.id,
      sessionKey,
      sessionData: encodeSession(user, secretKey, now),
      expireDate,
    });
    setCookie(c, "sessionid", sessionKey, {
      path: "/",
      maxAge: SESSION_SECONDS,
      expires: expireDate,
      httpOnly: true,
      sameSite: "Lax",
    });
    return c.json({ next: nextOnThisInstance(next) });
  });

  return app;
}
