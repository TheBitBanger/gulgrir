// A database Django's migrations create for one run of the tests and that is dropped after it.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { checkConfig } from "../src/config.ts";

declare module "vitest" {
  interface ProvidedContext {
    databaseSettings: Record<string, string>;
  }
}

const PREFIX = "gulgrir_vitest_";
const MANAGE = join(import.meta.dirname, "../../src/manage.py");

export default async function setup(project: TestProject) {
  const { ok, report, djangoEnv } = checkConfig(process.env);
  if (!ok) throw new Error(report.join("\n"));

  const name = `${PREFIX}${randomBytes(6).toString("hex")}`;
  const settings = { ...djangoEnv, GULGRIR_DB_NAME: name };
  const connect = async (database: string) => {
    const client = new Client({
      host: djangoEnv.GULGRIR_DB_HOST,
      port: Number(djangoEnv.GULGRIR_DB_PORT),
      user: djangoEnv.GULGRIR_DB_USER,
      password: djangoEnv.GULGRIR_DB_PASSWORD,
      database,
    });
    await client.connect();
    return client;
  };

  const server = await connect("postgres");
  // One run at a time, so none drops a database another has created but not yet connected to.
  await server.query("SELECT pg_advisory_lock(hashtext($1))", [PREFIX]);
  // A run stopped with Ctrl-C leaves its database behind, without any connection.
  const { rows } = await server.query(
    `SELECT datname FROM pg_database WHERE datname LIKE '${PREFIX}%'
       AND datname NOT IN (SELECT datname FROM pg_stat_activity WHERE datname IS NOT NULL)`,
  );
  for (const { datname } of rows) await server.query(`DROP DATABASE ${datname}`);

  await server.query(`CREATE DATABASE ${name}`);
  const inUse = await connect(name); // Tells another run that this database isn't a leftover.
  await server.query("SELECT pg_advisory_unlock(hashtext($1))", [PREFIX]);
  const drop = async () => {
    await inUse.end();
    // The app can't close its connections, so the drop has to.
    await server.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await server.end();
  };
  try {
    execFileSync("python", [MANAGE, "migrate", "--verbosity", "0"], {
      env: { ...process.env, ...settings },
      stdio: "pipe", // What it prints then shows only in the error of a failed migration.
    });
  } catch (error) {
    await drop();
    throw error;
  }
  project.provide("databaseSettings", settings);
  return drop;
}
