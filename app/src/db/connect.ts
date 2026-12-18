import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { causeOf } from "../cause.ts";
import type { Env } from "../config.ts";

/** Connects on first use, with the settings the configuration check resolved. */
export function connect(settings: Env): NodePgDatabase {
  const pool = new Pool({
    host: settings.GULGRIR_DB_HOST,
    port: Number(settings.GULGRIR_DB_PORT),
    user: settings.GULGRIR_DB_USER,
    password: settings.GULGRIR_DB_PASSWORD,
    database: settings.GULGRIR_DB_NAME,
    connectionTimeoutMillis: 5000,
  });
  // Without these listeners, losing a connection would end the process. The pool reports the idle
  // ones; a connection in use fails its own query, and the route that made it logs that.
  pool.on("error", (error) => console.error(`Database connection lost: ${causeOf(error)}`));
  pool.on("connect", (client) => client.on("error", () => {}));
  return drizzle(pool);
}
