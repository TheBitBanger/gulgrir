// Django's account tables; what may be written is in docs/system/design.md, Data ownership.
import { eq, lt } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { causeOf } from "../cause.ts";
import type { NewSession, User } from "../sign-in.ts";
import { authUser, djangoSession } from "./schema.ts";

const DAY = 24 * 60 * 60 * 1000;

export async function findUser(db: NodePgDatabase, username: string): Promise<User | undefined> {
  const [user] = await db
    .select({ id: authUser.id, password: authUser.password, isActive: authUser.isActive })
    .from(authUser)
    .where(eq(authUser.username, username));
  return user;
}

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
