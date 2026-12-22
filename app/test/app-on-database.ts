// The app on a real port over the disposable database, and the rows its tests start from.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, inject } from "vitest";
import { createNewApp } from "../src/new-app.ts";

const settings = inject("databaseSettings");
// Without a name, pg would fall back to one that may be the development database's.
if (!settings?.GULGRIR_DB_NAME) {
  throw new Error("Add this test file to the database project in vitest.config.ts.");
}

// The sessions in session.test.ts are signed with this key, for a user with this hash.
const SECRET_KEY = "not-a-secret-only-a-test-fixture";
const PASSWORD = "correct horse ñandú";
// Made by Django 5.2 from PASSWORD, with few iterations so that signing in is quick.
const PASSWORD_HASH = "pbkdf2_sha256$1000$djangosalt$XNRYufapHQGNz68XR++xoNwggywQr6Jkcs6bqyIkN/Y=";

export const db = new Pool({
  host: settings.GULGRIR_DB_HOST,
  port: Number(settings.GULGRIR_DB_PORT),
  user: settings.GULGRIR_DB_USER,
  password: settings.GULGRIR_DB_PASSWORD,
  database: settings.GULGRIR_DB_NAME,
});

const server = createServer();
let origin: string;

beforeAll(async () => {
  const newApp = await createNewApp(server, {
    ...settings,
    GULGRIR_DEBUG: "false",
    GULGRIR_SECRET_KEY: SECRET_KEY,
  });
  server.on("request", newApp);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((done) => server.close(done));
  await db.end();
});

export const request = (path: string, init?: RequestInit) => fetch(origin + path, init);

/** Runs an INSERT and returns the new row's id. */
export async function insert(table: string, row: Record<string, unknown>): Promise<number> {
  const columns = Object.keys(row).map((column) => `"${column}"`);
  const values = columns.map((_, i) => `$${i + 1}`);
  const { rows } = await db.query(
    `INSERT INTO ${table} (${columns}) VALUES (${values}) RETURNING id`,
    Object.values(row),
  );
  return Number(rows[0].id);
}

let users = 0;

/**
 * A user as Django creates one, profile included. Without `dayFrom`, the profile is added as an
 * older release adds it, without that column.
 */
export async function addUser({
  id,
  timezone = "America/Mexico_City",
  cutoff = "00:00",
  dayFrom,
}: {
  id?: number;
  timezone?: string;
  cutoff?: string;
  dayFrom?: string;
} = {}) {
  users += 1;
  const username = `user-${process.pid}-${users}`;
  const userId = await insert("auth_user", {
    ...(id && { id }),
    username,
    password: PASSWORD_HASH,
    is_active: true,
    is_superuser: false,
    is_staff: false,
    first_name: "",
    last_name: "",
    email: "",
    date_joined: new Date(),
  });
  await insert("tracker_profile", {
    user_id: userId,
    timezone,
    time_dashboard_day_cutoff: cutoff,
    ...(dayFrom && { time_dashboard_day_from: dayFrom }),
    date_format: "%d/%m/%Y",
    theme: "system",
    time_dashboard_mode: "",
    time_dashboard_window_key: "",
    time_dashboard_expand_depth: 3,
    time_dashboard_sort_dir: "desc",
    focus_default_target_minutes: 720,
    focus_default_overflow_soft_cap_minutes: 300,
  });
  return { id: userId, username };
}

/** Signs in through the app and returns the session's key. */
export async function signIn(username: string): Promise<string> {
  const res = await request("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password: PASSWORD }),
  });
  expect(res.status).toBe(200);
  return /^sessionid=(\w+)/.exec(res.headers.get("set-cookie") ?? "")![1]!;
}
