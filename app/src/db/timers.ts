// Timers in Django's tables; what may be written is in docs/system/design.md, Data ownership.
import { and, asc, desc, eq, isNotNull, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Entry, Group, TimerAction, TimersState } from "../timers-state.ts";
import {
  authUser,
  trackerItem,
  trackerProfile,
  trackerTimebucket,
  trackerTimebucketassignment,
  trackerTimelayout,
  trackerUseritem,
  trackerUseritemhistory,
} from "./schema.ts";

type Reader = Pick<NodePgDatabase, "select">;

// Not in SQL: PostgreSQL's image lacks some of the time zones Django offers, such as US/Pacific.
function dayOf(now: Date, timeZone: string, cutoff: string, shownFrom: string) {
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(timeZone);
  const date = local.toPlainDate();
  const day = Temporal.PlainTime.compare(local, cutoff) < 0 ? date.subtract({ days: 1 }) : date;
  const next = day.add({ days: 1 });
  const at = (date: Temporal.PlainDate, plainTime: string) =>
    date.toZonedDateTime({ timeZone, plainTime }).toInstant();
  const start = at(day, cutoff);
  const from = at(day, shownFrom);
  return {
    start: start.toString(),
    end: at(next, cutoff).toString(),
    from: (Temporal.Instant.compare(from, start) < 0 ? at(next, shownFrom) : from).toString(),
  };
}

async function readDefaultLayout(db: Reader, userId: number) {
  const [layout] = await db
    .select({ id: trackerTimelayout.id, open: trackerTimelayout.openInToday })
    .from(trackerTimelayout)
    .innerJoin(trackerProfile, eq(trackerProfile.userId, trackerTimelayout.userId))
    .where(eq(trackerTimelayout.userId, userId))
    .orderBy(
      desc(sql`${trackerTimelayout.id} IS NOT DISTINCT FROM ${trackerProfile.timeDefaultLayoutId}`),
      asc(trackerTimelayout.order),
      asc(trackerTimelayout.name),
    )
    .limit(1);
  return layout;
}

// With each path outermost first. Nothing in the database keeps a group out of itself.
async function readGroups(db: Reader, layoutId: number): Promise<Group[]> {
  const rows = await db
    .select({
      id: trackerTimebucket.id,
      name: trackerTimebucket.name,
      parentId: trackerTimebucket.parentId,
      open: trackerTimebucket.openInToday,
    })
    .from(trackerTimebucket)
    .where(eq(trackerTimebucket.layoutId, layoutId))
    .orderBy(trackerTimebucket.id);
  const groups = new Map(rows.map((row) => [row.id, row]));
  return rows.map((row) => {
    const path = new Set<typeof row>();
    let group: typeof row | undefined = row;
    while (group && !path.has(group)) {
      path.add(group);
      group = groups.get(group.parentId ?? 0);
    }
    return { id: row.id, path: [...path].map(({ name }) => name).reverse(), open: row.open };
  });
}

export async function readTimers(db: Reader, userId: number): Promise<TimersState> {
  const now = new Date();
  const [profile] = await db
    .select({
      timeZone: trackerProfile.timezone,
      cutoff: trackerProfile.timeDashboardDayCutoff,
      shownFrom: trackerProfile.timeDashboardDayFrom,
    })
    .from(trackerProfile)
    .where(eq(trackerProfile.userId, userId));
  if (!profile) throw new Error(`user ${userId} has no profile`);
  const today = dayOf(now, profile.timeZone, profile.cutoff, profile.shownFrom);
  const layout = await readDefaultLayout(db, userId);
  const groups = layout ? await readGroups(db, layout.id) : [];
  const paths = new Map(groups.map(({ id, path }) => [id, path]));
  if (layout) groups.push({ id: null, path: [], open: layout.open });

  const title = sql<string>`CASE WHEN ${trackerUseritem.isProject}
    THEN coalesce(nullif(${trackerUseritem.titleOverride}, ''), '(untitled project)')
    ELSE coalesce(${trackerItem.title}, '(untitled)') END`;
  const lastTrackedAt = sql<string | null>`max(${trackerUseritemhistory.endedAt})`;
  const isToday = sql`${trackerUseritemhistory.endedAt} >= ${today.start}
    AND ${trackerUseritemhistory.endedAt} < ${today.end}`;
  const rows = await db
    .select({
      id: trackerUseritem.id,
      title,
      groupId: trackerTimebucketassignment.bucketId,
      startedAt: trackerUseritem.timerStartedAt,
      lastTrackedAt,
      todaySeconds: sql<number>`floor(extract(epoch FROM coalesce(
        sum(${trackerUseritemhistory.duration}) FILTER (WHERE ${isToday}), '0')))::int`,
      entries: sql<Entry[]>`coalesce(
        json_agg(
          json_build_object(
            'startedAt', ${trackerUseritemhistory.startedAt},
            'endedAt', ${trackerUseritemhistory.endedAt}
          ) ORDER BY ${trackerUseritemhistory.startedAt}
        ) FILTER (WHERE ${isToday}), '[]')`,
    })
    .from(trackerUseritem)
    .leftJoin(trackerItem, eq(trackerItem.id, trackerUseritem.itemId))
    .leftJoin(
      trackerTimebucketassignment,
      and(
        eq(trackerTimebucketassignment.userItemId, trackerUseritem.id),
        eq(trackerTimebucketassignment.layoutId, layout?.id ?? 0),
        eq(trackerTimebucketassignment.assignmentMode, "bucket"),
      ),
    )
    .leftJoin(
      trackerUseritemhistory,
      and(
        eq(trackerUseritemhistory.userItemId, trackerUseritem.id),
        isNotNull(trackerUseritemhistory.duration),
      ),
    )
    .where(eq(trackerUseritem.userId, userId))
    .groupBy(trackerUseritem.id, trackerItem.id, trackerTimebucketassignment.id)
    .orderBy(
      sql`${trackerUseritem.timerStartedAt} DESC NULLS LAST`,
      sql`${lastTrackedAt} DESC NULLS LAST`,
      title,
      trackerUseritem.id,
    );

  const state: TimersState = {
    now: now.toISOString(),
    dayFrom: today.from,
    todaySeconds: 0,
    running: [],
    items: [],
    groups,
  };
  for (const { groupId, startedAt, lastTrackedAt, entries, ...item } of rows) {
    const tracked = {
      ...item,
      group: paths.get(groupId) ?? [],
      entries: entries.map(({ startedAt, endedAt }) => ({
        startedAt: new Date(startedAt).toISOString(),
        endedAt: new Date(endedAt).toISOString(),
      })),
    };
    state.todaySeconds += item.todaySeconds;
    if (startedAt) {
      state.running.push({ ...tracked, startedAt: new Date(startedAt).toISOString() });
    } else {
      state.items.push({
        ...tracked,
        lastTrackedAt: lastTrackedAt && new Date(lastTrackedAt).toISOString(),
      });
    }
  }
  return state;
}

// One person's presses, whatever the device, wait for each other here.
const lockUser = (tx: Reader, userId: number) =>
  tx.select({ id: authUser.id }).from(authUser).where(eq(authUser.id, userId)).for("no key update");

/** The state after the change, or undefined when the user has no such item. */
export async function changeTimers(
  db: NodePgDatabase,
  userId: number,
  action: TimerAction,
  itemId: number,
): Promise<TimersState | undefined> {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const items = await tx
      .select({ id: trackerUseritem.id, startedAt: trackerUseritem.timerStartedAt })
      .from(trackerUseritem)
      .where(
        and(
          eq(trackerUseritem.userId, userId),
          or(eq(trackerUseritem.id, itemId), isNotNull(trackerUseritem.timerStartedAt)),
        ),
      )
      .orderBy(trackerUseritem.id)
      .for("update");
    const pressed = items.find(({ id }) => id === itemId);
    if (!pressed) return undefined;

    // Read only now: a press that had to wait happens after the one it waited for.
    const now = new Date().toISOString();
    for (const { id, startedAt } of items) {
      const ends = action === "stop" ? id === itemId : id !== itemId;
      if (!startedAt || !ends) continue;
      // startedAt stays text: a Date would drop its microseconds.
      await tx.insert(trackerUseritemhistory).values({
        userItemId: id,
        eventType: "revisited",
        happenedAt: now,
        startedAt,
        endedAt: now,
        duration: sql`${now}::timestamptz - ${startedAt}::timestamptz`,
      });
      await tx
        .update(trackerUseritem)
        .set({ timerStartedAt: null })
        .where(eq(trackerUseritem.id, id));
    }
    if (action === "start" && !pressed.startedAt) {
      await tx
        .update(trackerUseritem)
        .set({ timerStartedAt: now })
        .where(eq(trackerUseritem.id, itemId));
    }
    return readTimers(tx, userId);
  });
}

/** The state after the change, or undefined when the user's default layout has no such group. */
export async function keepGroup(
  db: NodePgDatabase,
  userId: number,
  groupId: number | null,
  open: boolean,
): Promise<TimersState | undefined> {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const layout = await readDefaultLayout(tx, userId);
    if (!layout) return undefined;
    const { rowCount } =
      groupId === null
        ? await tx
            .update(trackerTimelayout)
            .set({ openInToday: open })
            .where(eq(trackerTimelayout.id, layout.id))
        : await tx
            .update(trackerTimebucket)
            .set({ openInToday: open })
            .where(
              and(eq(trackerTimebucket.id, groupId), eq(trackerTimebucket.layoutId, layout.id)),
            );
    return rowCount ? readTimers(tx, userId) : undefined;
  });
}
