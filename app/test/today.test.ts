import { describe, expect, it } from "vitest";
import type { TimersState } from "../src/timers-state.ts";
import { type TodayRow, today } from "../web/lib/today.ts";

const NOW = Date.parse("2026-12-19T18:00:00Z");

/** A group's names joined by "/", its title, its finished seconds, and for how long it has run. */
type Item = [group: string, title: string, seconds: number, runningFor?: number];

const pathOf = (group: string) => group.split("/").filter(Boolean);

/** `groups` says which are open; "" is the items in no group. */
function stateOf(groups: Record<string, boolean>, items: Item[]): TimersState {
  const tracked = items.map(([group, title, todaySeconds, runningFor], i) => ({
    item: { id: 100 + i, title, group: pathOf(group), todaySeconds, entries: [] },
    runningFor,
  }));
  return {
    now: new Date(NOW).toISOString(),
    dayFrom: new Date(NOW).toISOString(),
    todaySeconds: items.reduce((sum, [, , seconds]) => sum + seconds, 0),
    running: tracked.flatMap(({ item, runningFor }) =>
      runningFor === undefined
        ? []
        : [{ ...item, startedAt: new Date(NOW - runningFor * 1000).toISOString() }],
    ),
    items: tracked.flatMap(({ item, runningFor }) =>
      runningFor === undefined ? [{ ...item, lastTrackedAt: null }] : [],
    ),
    groups: Object.entries(groups).map(([group, open], i) => ({
      id: group ? i + 1 : null,
      path: pathOf(group),
      open,
    })),
  };
}

const linesOf = (rows: TodayRow[], indent = ""): string[] =>
  rows.flatMap((row) => [
    `${indent}${row.name} ${row.seconds}${row.running ? " running" : ""}`,
    ...("rows" in row ? linesOf(row.rows, `${indent}  `) : []),
  ]);

/** The total, then each row as "name seconds", indented under its group. */
const show = (state: TimersState, now = NOW) => {
  const { seconds, rows } = today(state, now);
  return [`${seconds}`, ...linesOf(rows)];
};

describe("today's rows (TIM-V8)", () => {
  it.each<[string, Record<string, boolean>, Item[], string[]]>([
    [
      "add up four levels deep, in groups that hold both items and groups",
      { Work: true, "Work/Code": true, "Work/Code/App": true, "Work/Code/App/Tests": true },
      [
        ["Work", "Email", 100],
        ["Work/Code", "Review", 200],
        ["Work/Code/App", "Screens", 400],
        ["Work/Code/App/Tests", "Rows", 800],
      ],
      [
        "1500",
        "Work 1500",
        "  Code 1400",
        "    App 1200",
        "      Tests 800",
        "        Rows 800",
        "      Screens 400",
        "    Review 200",
        "  Email 100",
      ],
    ],
    [
      "put the items in no group last, whatever their time",
      { Work: true, "": true },
      [
        ["", "Walk", 900],
        ["Work", "Email", 100],
        ["", "Nap", 500],
      ],
      ["1500", "Work 100", "  Email 100", "No group 1400", "  Walk 900", "  Nap 500"],
    ],
    [
      "are the items themselves when none used today has a group",
      { Work: true, "": false },
      [
        ["Work", "Email", 0],
        ["", "Walk", 900],
        ["", "Nap", 0, 60],
      ],
      ["960", "Walk 900", "Nap 60 running"],
    ],
    [
      "are the items themselves without a layout",
      {},
      [
        ["", "Nap", 500],
        ["", "Walk", 900],
      ],
      ["1400", "Walk 900", "Nap 500"],
    ],
    [
      "count what is being timed, and mark it and its own groups",
      {
        Work: true,
        "Work/Reading": true,
        Leisure: true,
        "Leisure/Reading": true,
        "": true,
      },
      [
        ["Work", "Email", 100],
        ["Work/Reading", "Manual", 200, 300],
        ["Leisure/Reading", "Dune", 50],
        ["", "Walk", 0, 20],
      ],
      [
        "670",
        "Work 600 running",
        "  Reading 500 running",
        "    Manual 500 running",
        "  Email 100",
        "Leisure 50",
        "  Reading 50",
        "    Dune 50",
        "No group 20 running",
        "  Walk 20 running",
      ],
    ],
    [
      "leave out what has no time, unless it is being timed",
      { Work: true, "Work/Code": true, "Work/Reading": true, Leisure: true, "": true },
      [
        ["Work", "Email", 100],
        ["Work", "Taxes", 0],
        ["Work/Code", "Review", 0],
        ["Work/Reading", "Manual", 0, 0],
        ["Leisure", "Guitar", 0],
        ["", "Walk", 0],
      ],
      ["100", "Work 100 running", "  Email 100", "  Reading 0 running", "    Manual 0 running"],
    ],
    [
      "put the most time first and equal times by name, groups and items alike",
      { Work: true, "Work/Code": false, "Work/Admin": false, Art: false, Leisure: false },
      [
        ["Work", "Budget", 100],
        ["Work/Code", "Review", 100],
        ["Work/Admin", "Forms", 100],
        ["Work", "Zoning", 300],
        ["Leisure", "Guitar", 700],
        ["Art", "Sketch", 600],
      ],
      [
        "1900",
        "Leisure 700",
        "Art 600",
        "Work 600",
        "  Zoning 300",
        "  Admin 100",
        "  Budget 100",
        "  Code 100",
      ],
    ],
  ])("%s", (_, groups, items, expected) => {
    expect(show(stateOf(groups, items))).toEqual(expected);
  });

  it("change places when what is being timed overtakes another", () => {
    const state = stateOf({ Work: true, Leisure: false }, [
      ["Work", "Email", 200],
      ["Work", "Review", 100, 50],
      ["Leisure", "Guitar", 400],
    ]);

    expect(show(state)).toEqual([
      "750",
      "Leisure 400",
      "Work 350 running",
      "  Email 200",
      "  Review 150 running",
    ]);
    expect(show(state, NOW + 60_000)).toEqual([
      "810",
      "Work 410 running",
      "  Review 210 running",
      "  Email 200",
      "Leisure 400",
    ]);
  });

  it("stop at a closed group, and go on inside an open one", () => {
    const state = stateOf({ Work: false, "Work/Code": true, Leisure: true, "": false }, [
      ["Work/Code", "Review", 300],
      ["Leisure", "Guitar", 200],
      ["", "Walk", 100],
    ]);

    expect(today(state, NOW)).toEqual({
      seconds: 600,
      rows: [
        { group: 1, name: "Work", seconds: 300, running: false, open: false, rows: [] },
        {
          group: 3,
          name: "Leisure",
          seconds: 200,
          running: false,
          open: true,
          rows: [{ item: 101, name: "Guitar", seconds: 200, running: false }],
        },
        { group: null, name: "No group", seconds: 100, running: false, open: false, rows: [] },
      ],
    });
  });
});
