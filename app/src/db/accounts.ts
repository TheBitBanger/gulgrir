// Django's account tables; what may be written is in docs/system/design.md, Data ownership.
import { and, eq, gt, lt, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { causeOf } from "../cause.ts";
import type { NewSession, User } from "../sign-in.ts";
import { authUser, djangoSession } from "./schema.ts";

const DAY = 24 * 60 * 60 * 1000;

async function selectUser(db: NodePgDatabase, where: SQL): Promise<User | undefined> {
  const [user] = await db
    .select({ id: authUser.id, password: authUser.password, isActive: authUser.isActive })
    .from(authUser)
    .where(where);
  return user;
}

export const findUser = (db: NodePgDatabase, username: string) =>
  selectUser(db, eq(authUser.username, username));

export const findUserById = (db: NodePgDatabase, id: number) => selectUser(db, eq(authUser.id, id));

export async function saveSession(
  db: NodePgDatabase,
  { userId, sessionKey, sessionData, expireDate }: NewSession,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(djangoSession)
      .values({ sessionKey, sessionData, expireDate: expireDate.toISOString() });
    await tx
      .update(authUser)
      .set({ lastLogin: new Date().toISOString() })
      .where(eq(authUser.id, userId));
  });
}

/** The data of a session that hasn't expired. */
export async function findSession(
  db: NodePgDatabase,
  sessionKey: string,
): Promise<string | undefined> {
  const [session] = await db
    .select({ data: djangoSession.sessionData })
    .from(djangoSession)
    .where(
      and(
        eq(djangoSession.sessionKey, sessionKey),
        gt(djangoSession.expireDate, new Date().toISOString()),
      ),
    );
  return session?.data;
}

/** False when the session was deleted in the meantime. */
export async function extendSession(
  db: NodePgDatabase,
  sessionKey: string,
  expireDate: Date,
): Promise<boolean> {
  const { rowCount } = await db
    .update(djangoSession)
    .set({ expireDate: expireDate.toISOString() })
    .where(eq(djangoSession.sessionKey, sessionKey));
  return rowCount === 1;
}

/** Deletes expired sessions now and then once a day. */
export function cleanSessionsDaily(db: NodePgDatabase): void {
  const clean = () =>
    db
      .delete(djangoSession)
      .where(lt(djangoSession.expireDate, new Date().toISOString()))
      .catch((error: unknown) =>
        console.error(`Expired sessions were not removed: ${causeOf(error)}`),
      );
  clean();
  setInterval(clean, DAY);
}
