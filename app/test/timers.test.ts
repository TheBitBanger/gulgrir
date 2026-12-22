import { describe, expect, it, vi } from "vitest";
import { addUser, db, insert, request, signIn } from "./app-on-database.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Item {
  id: number;
  title: string;
  group: string[];
  todaySeconds: number;
  entries: { startedAt: string; endedAt: string }[];
}

interface TimersState {
  now: string;
  dayFrom: string;
  todaySeconds: number;
  running: (Item & { startedAt: string })[];
  items: (Item & { lastTrackedAt: string | null })[];
  groups: { id: number | null; path: string[]; open: boolean }[];
}

interface User {
  id: number;
  username: string;
  cookie: string;
}

const addSignedInUser = async (options?: Parameters<typeof addUser>[0]): Promise<User> => {
  const { id, username } = await addUser(options);
  return { id, username, cookie: `sessionid=${await signIn(username)}` };
};

// With microseconds, as Django stores times.
const ago = (ms: number) => new Date(Date.now() - ms).toISOString().replace("Z", "456Z");

const addItem = (
  user: User,
  title: string,
  { runningSince, shelf = "in_progress" }: { runningSince?: string; shelf?: string } = {},
) =>
  insert("tracker_useritem", {
    user_id: user.id,
    is_project: true,
    title_override: title,
    shelf,
    tier: 0,
    is_redoing: false,
    is_endless: false,
    is_pinned: false,
    timer_started_at: runningSince ?? null,
    created_at: new Date(),
  });

const addEntry = (item: number, start: number, end: number) =>
  insert("tracker_useritemhistory", {
    user_item_id: item,
    event_type: "revisited",
    happened_at: new Date(end),
    started_at: new Date(start),
    ended_at: new Date(end),
    duration: `${end - start} milliseconds`,
  });

// Django adds one when an item is marked as completed; it holds no tracked time.
const addCompletion = (item: number) =>
  insert("tracker_useritemhistory", {
    user_item_id: item,
    event_type: "completed",
    happened_at: new Date(),
  });

const addLayout = (user: User, name: string, order: number) =>
  insert("tracker_timelayout", {
    user_id: user.id,
    name,
    order,
    description: "",
    created_at: new Date(),
  });

// Without the column that keeps a group open, as an older release adds them.
const addGroup = (layout: number, name: string, parent?: number) =>
  insert("tracker_timebucket", {
    layout_id: layout,
    name,
    parent_id: parent ?? null,
    order: 0,
  });

const chooseLayout = (user: User, layout: number | null) =>
  db.query("UPDATE tracker_profile SET time_default_layout_id = $2 WHERE user_id = $1", [
    user.id,
    layout,
  ]);

const TIMES = ["now", "dayFrom", "startedAt", "endedAt", "lastTrackedAt"];

// The state, with its times in one notation so they can be compared.
const readState = async (res: Response): Promise<TimersState> => {
  expect(res.status).toBe(200);
  return JSON.parse(await res.text(), (key, value) => {
    if (!TIMES.includes(key) || value === null) return value;
    expect(value).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|\+00:00)$/);
    return new Date(value).toISOString();
  });
};

const getState = async (user: User) =>
  readState(await request("/api/timers", { headers: { cookie: user.cookie } }));

const post = (user: User, path: string, body: string, contentType = "application/json") =>
  request(path, {
    method: "POST",
    headers: { cookie: user.cookie, "content-type": contentType },
    body,
  });

const press = (user: User, action: "start" | "stop", item: number) =>
  post(user, `/api/timers/${action}`, JSON.stringify({ item }));

const pressGroup = (user: User, action: "open" | "close", group: number | null) =>
  post(user, `/api/timers/${action}`, JSON.stringify({ group }));

// Times are read as text because a Date would drop their microseconds.
const runningRows = async (user: User): Promise<{ item: number; startedAt: string }[]> => {
  const { rows } = await db.query(
    `SELECT id::int AS item, timer_started_at::text AS "startedAt" FROM tracker_useritem
     WHERE user_id = $1 AND timer_started_at IS NOT NULL ORDER BY id`,
    [user.id],
  );
  return rows;
};

const entryRows = async (user: User) => {
  const { rows } = await db.query(
    `SELECT user_item_id::int AS item, event_type AS event, started_at::text AS "startedAt",
       ended_at::text AS "endedAt", happened_at::text AS "happenedAt",
       duration = ended_at - started_at AS "durationFits"
     FROM tracker_useritemhistory WHERE user_item_id IN
       (SELECT id FROM tracker_useritem WHERE user_id = $1)
     ORDER BY user_item_id, id`,
    [user.id],
  );
  return rows;
};

const entry = (item: number, startedAt: string, endedAt: string) => ({
  item,
  event: "revisited",
  startedAt,
  endedAt,
  happenedAt: endedAt,
  durationFits: true,
});

describe("starting an item ends the one before it (TIM-V1)", () => {
  it.each([
    ["one timer", ["Reading"]],
    ["two timers left by the old app", ["Reading", "Cooking"]],
  ])("%s", async (_, titles) => {
    const ana = await addSignedInUser();
    for (const [i, title] of titles.entries()) {
      await addItem(ana, title, { runningSince: ago((i + 1) * HOUR) });
    }
    const before = await runningRows(ana);
    const next = await addItem(ana, "Guitar");

    const state = await readState(await press(ana, "start", next));

    const [started, ...others] = await runningRows(ana);
    expect(others).toEqual([]);
    expect(started?.item).toBe(next);
    expect(await entryRows(ana)).toEqual(
      before.map(({ item, startedAt }) => entry(item, startedAt, started!.startedAt)),
    );
    const startedAt = new Date(started!.startedAt).toISOString();
    expect(state.running).toMatchObject([{ id: next, startedAt }]);
    expect(state.items.map((item) => item.lastTrackedAt)).toEqual(titles.map(() => startedAt));
  });

  it("stopping adds one entry and clears the start", async () => {
    const ana = await addSignedInUser();
    const item = await addItem(ana, "Reading", { runningSince: ago(HOUR) });
    const [timer] = await runningRows(ana);

    const before = Date.now();
    const state = await readState(await press(ana, "stop", item));
    const after = Date.now();

    expect(await runningRows(ana)).toEqual([]);
    const entries = await entryRows(ana);
    const endedAt = entries[0]?.endedAt;
    expect(entries).toEqual([entry(item, timer!.startedAt, endedAt)]);
    expect(Date.parse(endedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(endedAt)).toBeLessThanOrEqual(after);
    expect(state.running).toEqual([]);
    expect(state.items).toMatchObject([
      { id: item, lastTrackedAt: new Date(endedAt).toISOString() },
    ]);
  });
});

describe("repeated and simultaneous presses do no harm (TIM-V2)", () => {
  it("starting the running item keeps its start", async () => {
    const ana = await addSignedInUser();
    const item = await addItem(ana, "Reading", { runningSince: ago(HOUR) });
    const timers = await runningRows(ana);

    const state = await readState(await press(ana, "start", item));

    expect(await runningRows(ana)).toEqual(timers);
    expect(await entryRows(ana)).toEqual([]);
    expect(state.running).toMatchObject([
      { id: item, startedAt: new Date(timers[0]!.startedAt).toISOString() },
    ]);
  });

  it("a second stop adds no entry", async () => {
    const ana = await addSignedInUser();
    const item = await addItem(ana, "Reading", { runningSince: ago(HOUR) });
    await readState(await press(ana, "stop", item));
    const entries = await entryRows(ana);

    const state = await readState(await press(ana, "stop", item));

    expect(entries).toHaveLength(1);
    expect(await entryRows(ana)).toEqual(entries);
    expect(state.running).toEqual([]);
  });

  it("several stops at once add one entry", async () => {
    const ana = await addSignedInUser();
    const item = await addItem(ana, "Reading");

    for (let round = 1; round <= 5; round++) {
      await readState(await press(ana, "start", item));
      const answers = await Promise.all(Array.from({ length: 12 }, () => press(ana, "stop", item)));

      for (const answer of answers) expect((await readState(answer)).running).toEqual([]);
      expect(await entryRows(ana)).toHaveLength(round);
    }
  });

  it("several items started at once leave one running and no overlapping entries", async () => {
    const ana = await addSignedInUser();
    const items: number[] = [];
    for (let i = 0; i < 12; i++) items.push(await addItem(ana, `Item ${i}`));

    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all(items.map((item) => press(ana, "start", item)));

      for (const answer of answers) expect((await readState(answer)).running).toHaveLength(1);
      expect(await runningRows(ana)).toHaveLength(1);
    }

    // Each entry starts exactly when the one before it ended, the running timer last.
    const { rows } = await db.query(
      `WITH spans AS (
         SELECT started_at, ended_at FROM tracker_useritemhistory
         WHERE user_item_id = ANY($1)
         UNION ALL
         SELECT timer_started_at, NULL FROM tracker_useritem
         WHERE id = ANY($1) AND timer_started_at IS NOT NULL
       ), ordered AS (
         SELECT *, lag(ended_at) OVER (ORDER BY started_at, ended_at) AS previous_end FROM spans
       )
       SELECT started_at::text, ended_at::text, previous_end::text FROM ordered
       WHERE ended_at < started_at OR previous_end <> started_at`,
      [items],
    );
    expect(rows).toEqual([]);
  });
});

describe("lists what can be started (TIM-V3)", () => {
  it("every item that isn't running, the last one tracked first", async () => {
    const ana = await addSignedInUser();
    const daysAgo = (days: number) => Date.now() - days * DAY;
    const libraryItem = await insert("tracker_item", {
      title: "Dune",
      media_type: "book",
      created_at: new Date(),
      updated_at: new Date(),
    });
    const running = await addItem(ana, "Running", { runningSince: ago(HOUR) });
    const finished = await addItem(ana, "Finished", { shelf: "done" });
    const recent = await addItem(ana, "Recent");
    const dune = await addItem(ana, "Dune");
    await db.query(
      "UPDATE tracker_useritem SET is_project = false, title_override = NULL, item_id = $2 WHERE id = $1",
      [dune, libraryItem],
    );
    const neverB = await addItem(ana, "Never B", { shelf: "backlog" });
    const neverA = await addItem(ana, "Never A", { shelf: "done" });
    // Neither the order of the rows nor a newer completion decides, only when an entry ended.
    const lastTracked = { recent: daysAgo(2), dune: daysAgo(3), finished: daysAgo(4) };
    await addEntry(recent, lastTracked.recent - HOUR, lastTracked.recent);
    await addEntry(recent, daysAgo(10) - HOUR, daysAgo(10));
    await addEntry(dune, lastTracked.dune - HOUR, lastTracked.dune);
    await addEntry(finished, lastTracked.finished - HOUR, lastTracked.finished);
    await addCompletion(finished);
    await addCompletion(neverA);

    const before = Date.now();
    const state = await getState(ana);
    const after = Date.now();

    const nothingToday = { group: [], todaySeconds: 0, entries: [] };
    const at = (time: number) => new Date(time).toISOString();
    expect(state).toEqual({
      now: expect.any(String),
      dayFrom: expect.any(String), // TIM-V12 checks it.
      todaySeconds: 0,
      running: [
        {
          id: running,
          title: "Running",
          ...nothingToday,
          startedAt: new Date((await runningRows(ana))[0]!.startedAt).toISOString(),
        },
      ],
      items: [
        { id: recent, title: "Recent", ...nothingToday, lastTrackedAt: at(lastTracked.recent) },
        { id: dune, title: "Dune", ...nothingToday, lastTrackedAt: at(lastTracked.dune) },
        {
          id: finished,
          title: "Finished",
          ...nothingToday,
          lastTrackedAt: at(lastTracked.finished),
        },
        { id: neverA, title: "Never A", ...nothingToday, lastTrackedAt: null },
        { id: neverB, title: "Never B", ...nothingToday, lastTrackedAt: null },
      ],
      groups: state.groups, // TIM-V9 checks them.
    });
    expect(Date.parse(state.now)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(state.now)).toBeLessThanOrEqual(after);
  });

  it("with groups from the default layout: the user's choice, or else their first", async () => {
    const ana = await addSignedInUser();
    const assign = (layout: number, item: number, group?: number) =>
      insert("tracker_timebucketassignment", {
        layout_id: layout,
        user_item_id: item,
        bucket_id: group ?? null,
        assignment_mode: group ? "bucket" : "top_level",
        updated_at: new Date(),
      });
    const nested = await addItem(ana, "Nested", { runningSince: ago(HOUR) });
    const topLevel = await addItem(ana, "Top level");
    const unplaced = await addItem(ana, "Unplaced");
    const chosen = await addLayout(ana, "A", 1);
    const second = await addLayout(ana, "C", 0);
    const first = await addLayout(ana, "B", 0); // Layouts go by order, then by name.
    const work = await addGroup(chosen, "Work");
    await assign(chosen, nested, await addGroup(chosen, "Reading", work));
    await assign(chosen, topLevel);
    await assign(second, nested, await addGroup(second, "Second"));
    await assign(first, nested, await addGroup(first, "First"));
    const groups = async () => {
      const { running, items } = await getState(ana);
      return Object.fromEntries([...running, ...items].map(({ id, group }) => [id, group]));
    };

    await chooseLayout(ana, chosen);
    expect(await groups()).toEqual({
      [nested]: ["Work", "Reading"],
      [topLevel]: [],
      [unplaced]: [],
    });

    await chooseLayout(ana, null);
    expect(await groups()).toEqual({ [nested]: ["First"], [topLevel]: [], [unplaced]: [] });
  });

  // The zone is chosen so that its clock shows this hour now, or the next where that is UTC.
  it.each([
    ["before the cutoff, when the day is still yesterday's", 0],
    ["after the cutoff", 12],
  ])("with today's time since a 03:00 cutoff, %s", async (_, hour) => {
    const now = Date.now();
    const fromUtc = hour - new Date(now).getUTCHours() || 1;
    const offset = fromUtc < -11 ? fromUtc + 24 : fromUtc;
    const dayStart = Math.floor((now + (offset - 3) * HOUR) / DAY) * DAY - (offset - 3) * HOUR;
    const ana = await addSignedInUser({
      timezone: `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`, // Its signs are reversed.
      cutoff: "03:00",
    });
    const running = await addItem(ana, "Running", { runningSince: ago(MINUTE) });
    const idle = await addItem(ana, "Idle");
    // Counted whole, though most of it was before the day started.
    await addEntry(idle, dayStart - HOUR, dayStart + MINUTE);
    await addEntry(idle, dayStart + 2 * MINUTE, dayStart + 5 * MINUTE);
    await addEntry(idle, dayStart - 3 * HOUR, dayStart - MINUTE);
    await addEntry(running, dayStart + 5 * MINUTE, dayStart + 6 * MINUTE);

    const state = await getState(ana);

    expect(state.items).toMatchObject([{ id: idle, todaySeconds: 61 * 60 + 3 * 60 }]);
    expect(state.running).toMatchObject([{ id: running, todaySeconds: 60 }]);
    expect(state.todaySeconds).toBe(61 * 60 + 3 * 60 + 60);
  });
});

describe("touches only the user's own items (TIM-V4)", () => {
  it("lists and ends only the user's own", async () => {
    const [ana, bob] = [await addSignedInUser(), await addSignedInUser()];
    const own = await addItem(ana, "Ana's");
    const bobs = await addItem(bob, "Bob's");
    await addItem(bob, "Bob's running", { runningSince: ago(HOUR) });
    await addEntry(bobs, Date.now() - 2 * MINUTE, Date.now() - MINUTE);
    const timers = await runningRows(bob);

    const idle = await getState(ana);
    const started = await readState(await press(ana, "start", own));

    expect(idle).toMatchObject({ todaySeconds: 0, running: [], items: [{ id: own }] });
    expect(started).toMatchObject({ todaySeconds: 0, running: [{ id: own }], items: [] });
    expect(await runningRows(bob)).toEqual(timers);
  });

  it.each(["start", "stop"] as const)("404 to %s another user's item or none", async (action) => {
    const [ana, bob] = [await addSignedInUser(), await addSignedInUser()];
    await addItem(ana, "Ana's", { runningSince: ago(HOUR) });
    const idle = await addItem(bob, "Bob's");
    const running = await addItem(bob, "Bob's running", { runningSince: ago(HOUR) });
    const rows = async () =>
      Promise.all([runningRows(ana), runningRows(bob), entryRows(ana), entryRows(bob)]);
    const before = await rows();

    for (const item of [idle, running, 2_000_000_000]) {
      const res = await press(ana, action, item);

      expect({ status: res.status, body: await res.text() }).toEqual({
        status: 404,
        body: `{"error":"That item doesn't exist."}`,
      });
    }
    expect(await rows()).toEqual(before);
  });
});

describe("refuses what is not a JSON request (TIM-V4)", () => {
  const json = "application/json";

  // A page on another site can send the first two without the browser asking first.
  it.each([
    [415, "text/plain", (id: number) => JSON.stringify({ item: id })],
    [415, "application/x-www-form-urlencoded", (id: number) => `item=${id}`],
    [400, json, (id: number) => `item=${id}`],
    [400, json, () => "null"],
    [400, json, () => "{}"],
    [400, json, (id: number) => JSON.stringify({ item: String(id) })],
    [400, json, () => '{"item":1.5}'],
    [400, json, () => '{"item":1e300}'],
  ])("%i for %s, body %#", async (status, contentType, body) => {
    const ana = await addSignedInUser();
    const running = await addItem(ana, "Running", { runningSince: ago(HOUR) });
    const idle = await addItem(ana, "Idle");
    const timers = await runningRows(ana);

    const start = await post(ana, "/api/timers/start", body(idle), contentType);
    const stop = await post(ana, "/api/timers/stop", body(running), contentType);

    expect([start.status, stop.status]).toEqual([status, status]);
    expect(await runningRows(ana)).toEqual(timers);
    expect(await entryRows(ana)).toEqual([]);
  });
});

describe("a change that fails loses nothing (TIM-V7)", () => {
  it.each(["start", "stop"] as const)("%s", async (action) => {
    const ana = await addSignedInUser();
    const running = await addItem(ana, "Running", { runningSince: ago(HOUR) });
    const idle = await addItem(ana, "Idle");
    const timers = await runningRows(ana);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Both actions end the running timer, and the database now refuses its entry.
    await db.query(
      `ALTER TABLE tracker_useritemhistory ADD CONSTRAINT refuse_entry
       CHECK (user_item_id <> ${running}) NOT VALID`,
    );
    try {
      const res = await press(ana, action, action === "start" ? idle : running);

      expect({ status: res.status, body: await res.text() }).toEqual({
        status: 500,
        body: '{"error":"Something went wrong on the server. The container log says what."}',
      });
      expect(log).toHaveBeenCalledOnce();
      expect(log.mock.calls[0]!.join(" ")).toContain("refuse_entry");
    } finally {
      log.mockRestore();
      await db.query("ALTER TABLE tracker_useritemhistory DROP CONSTRAINT refuse_entry");
    }
    expect(await runningRows(ana)).toEqual(timers);
    expect(await entryRows(ana)).toEqual([]);
  });

  it("when the connection is lost halfway", async () => {
    const ana = await addSignedInUser();
    const running = await addItem(ana, "Running", { runningSince: ago(HOUR) });
    const timers = await runningRows(ana);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Holding the user's row keeps the change waiting inside its transaction.
    const holder = await db.connect();
    try {
      await holder.query("BEGIN");
      const { rows } = await holder.query("SELECT pg_backend_pid() AS pid");
      await holder.query("SELECT 1 FROM auth_user WHERE id = $1 FOR UPDATE", [ana.id]);
      const answer = press(ana, "stop", running);
      await vi.waitFor(async () => {
        const ended = await db.query(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
           WHERE $1 = ANY(pg_blocking_pids(pid))`,
          [rows[0].pid],
        );
        expect(ended.rowCount).toBe(1);
      });
      expect((await answer).status).toBe(500);
    } finally {
      holder.release(true); // Closes the connection, which also ends its transaction.
      log.mockRestore();
    }

    expect(await runningRows(ana)).toEqual(timers);
    expect(await entryRows(ana)).toEqual([]);
    expect((await readState(await press(ana, "stop", running))).running).toEqual([]);
  });
});

describe("a group stays as it was left (TIM-V9)", () => {
  const openIn = (state: TimersState) =>
    state.groups.filter(({ open }) => open).map(({ id }) => id);

  it("lists the default layout's groups, all closed at first", async () => {
    const ana = await addSignedInUser();
    expect((await getState(ana)).groups).toEqual([]);
    const other = await addLayout(ana, "Other", 0);
    const chosen = await addLayout(ana, "Chosen", 1);
    await chooseLayout(ana, chosen);
    await addGroup(other, "Elsewhere");
    const work = await addGroup(chosen, "Work");
    const code = await addGroup(chosen, "Code", work);
    const app = await addGroup(chosen, "App", code);

    const { groups } = await getState(ana);

    expect(groups.at(-1)).toEqual({ id: null, path: [], open: false });
    expect(groups.slice(0, -1).sort((a, b) => a.path.length - b.path.length)).toEqual([
      { id: work, path: ["Work"], open: false },
      { id: code, path: ["Work", "Code"], open: false },
      { id: app, path: ["Work", "Code", "App"], open: false },
    ]);
  });

  it("in every session, however often it is pressed", async () => {
    const laptop = await addSignedInUser();
    const phone = { ...laptop, cookie: `sessionid=${await signIn(laptop.username)}` };
    const layout = await addLayout(laptop, "Layout", 0);
    const nested = await addGroup(layout, "Reading", await addGroup(layout, "Work"));
    const pressed = async (...press: Parameters<typeof pressGroup>) =>
      openIn(await readState(await pressGroup(...press)));

    expect(await pressed(laptop, "open", nested)).toEqual([nested]);
    expect(await pressed(laptop, "open", nested)).toEqual([nested]);
    expect(await pressed(laptop, "open", null)).toEqual([nested, null]);
    expect(await pressed(laptop, "open", null)).toEqual([nested, null]);
    expect(openIn(await getState(phone))).toEqual([nested, null]);

    expect(await pressed(phone, "close", nested)).toEqual([null]);
    expect(await pressed(phone, "close", nested)).toEqual([null]);
    expect(await pressed(phone, "close", null)).toEqual([]);
    expect(await pressed(phone, "close", null)).toEqual([]);
    expect(openIn(await getState(laptop))).toEqual([]);
  });

  it.each([
    ["open", "close"],
    ["close", "open"],
  ] as const)(
    "404 to %s a group that isn't in the user's default layout",
    async (action, before) => {
      const [ana, bob] = [await addSignedInUser(), await addSignedInUser()];
      const bobs = await addGroup(await addLayout(bob, "Bob's", 0), "Bob's");
      const other = await addLayout(ana, "Other", 1);
      const elsewhere = await addGroup(other, "Elsewhere");
      const chosen = await addLayout(ana, "Chosen", 0);
      await addGroup(chosen, "Work");
      const groups = async () => {
        const inDefault = (await getState(ana)).groups;
        await chooseLayout(ana, other);
        const inOther = (await getState(ana)).groups;
        await chooseLayout(ana, chosen);
        return [inDefault, inOther, (await getState(bob)).groups];
      };
      // So that a press that got through would show.
      await readState(await pressGroup(bob, before, bobs));
      await chooseLayout(ana, other);
      await readState(await pressGroup(ana, before, elsewhere));
      await chooseLayout(ana, chosen);
      const left = await groups();

      for (const group of [bobs, elsewhere, 2_000_000_000]) {
        const res = await pressGroup(ana, action, group);

        expect({ status: res.status, body: await res.text() }).toEqual({
          status: 404,
          body: `{"error":"That group doesn't exist."}`,
        });
      }
      expect(await groups()).toEqual(left);
    },
  );

  it.each([
    [415, "text/plain", (id: number) => JSON.stringify({ group: id })],
    [415, "application/x-www-form-urlencoded", (id: number) => `group=${id}`],
    [400, "application/json", (id: number) => `group=${id}`],
    [400, "application/json", () => "{}"], // Not the same as a null group.
    [400, "application/json", (id: number) => JSON.stringify({ group: String(id) })],
    [400, "application/json", () => '{"group":0}'],
    [400, "application/json", () => '{"group":1.5}'],
    [400, "application/json", () => '{"group":9007199254740993}'],
  ])("%i for %s, body %#", async (status, contentType, body) => {
    const ana = await addSignedInUser();
    const layout = await addLayout(ana, "Layout", 0);
    const opened = await addGroup(layout, "Opened");
    const closed = await addGroup(layout, "Closed");

    const open = await post(ana, "/api/timers/open", body(closed), contentType);
    expect(open.status).toBe(status);
    expect(openIn(await getState(ana))).toEqual([]);

    await readState(await pressGroup(ana, "open", opened));
    const close = await post(ana, "/api/timers/close", body(opened), contentType);
    expect(close.status).toBe(status);
    expect(openIn(await getState(ana))).toEqual([opened]);
  });
});

describe("what the day is made of (TIM-V12)", () => {
  // Its zone is chosen so that its clock shows this hour now, or the next where that is UTC. `at`
  // takes hours since midnight there.
  const placeAt = (hour: number) => {
    const now = Date.now();
    const fromUtc = hour - new Date(now).getUTCHours() || 1;
    const offset = fromUtc < -11 ? fromUtc + 24 : fromUtc;
    const midnight = Math.floor((now + offset * HOUR) / DAY) * DAY - offset * HOUR;
    return {
      timezone: `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`, // Its signs are reversed.
      at: (hours: number) => midnight + hours * HOUR,
    };
  };
  const span = (start: number, end: number) => ({
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(end).toISOString(),
  });

  it("today's entries, whole and oldest first, on the item they belong to", async () => {
    // Ana's day started this morning, and Bob's yesterday morning.
    const noon = placeAt(12);
    const night = placeAt(2);
    const ana = await addSignedInUser({ timezone: noon.timezone, cutoff: "03:00" });
    const bob = await addSignedInUser({ timezone: night.timezone, cutoff: "05:30" });
    const add = async (user: User, at: (hours: number) => number, entries: [number, number][]) => {
      const item = await addItem(user, "Idle");
      for (const [start, end] of entries) await addEntry(item, at(start), at(end));
      await addCompletion(item);
      return item;
    };
    const anas = await add(ana, noon.at, [
      [9, 9.5],
      [1, 3.25],
      [0.5, 2.75],
    ]);
    const bobs = await add(bob, night.at, [
      [0.25, 0.5],
      [-20, -18.25],
      [-20.5, -19],
    ]);
    const running = await addItem(ana, "Running", { runningSince: ago(MINUTE) });
    await addEntry(running, noon.at(10), noon.at(10.25));
    await addEntry(running, noon.at(5), noon.at(6));
    const untouched = await addItem(bob, "Untouched", { runningSince: ago(MINUTE) });

    const [anasState, bobsState] = [await getState(ana), await getState(bob)];

    const entriesIn = ({ running, items }: TimersState) =>
      Object.fromEntries([...running, ...items].map(({ id, entries }) => [id, entries]));
    expect(entriesIn(anasState)).toEqual({
      [anas]: [span(noon.at(1), noon.at(3.25)), span(noon.at(9), noon.at(9.5))],
      [running]: [span(noon.at(5), noon.at(6)), span(noon.at(10), noon.at(10.25))],
    });
    expect(entriesIn(bobsState)).toEqual({
      [bobs]: [span(night.at(-20), night.at(-18.25)), span(night.at(0.25), night.at(0.5))],
      [untouched]: [],
    });
  });

  // Hours since midnight on the user's calendar, so 26 is 02:00 tomorrow.
  it.each<[string, number, string, string | undefined, number]>([
    ["08:00 for a profile without the column", 12, "03:00", undefined, 8],
    ["08:00 yesterday for one whose day started then", 2, "05:30", undefined, -16],
    ["the chosen hour", 12, "03:00", "09:30", 9.5],
    ["the chosen hour yesterday, when the day started then", 2, "05:30", "07:15", -16.75],
    ["the chosen hour while it lies ahead", 12, "03:00", "20:00", 20],
    ["the next calendar day for an hour before the cutoff", 12, "03:00", "02:00", 26],
    ["the next calendar day for one whose day started yesterday", 2, "05:30", "04:00", 4],
    ["the day's start when the chosen hour is the cutoff", 2, "05:30", "05:30", -18.5],
  ])("is shown from %s", async (_, hour, cutoff, dayFrom, expected) => {
    const { timezone, at } = placeAt(hour);
    const user = await addSignedInUser({ timezone, cutoff, ...(dayFrom && { dayFrom }) });

    const state = await getState(user);

    expect(state.dayFrom).toBe(new Date(at(expected)).toISOString());
  });
});
