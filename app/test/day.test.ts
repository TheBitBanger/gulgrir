import { describe, expect, it } from "vitest";
import type { TimersState } from "../src/timers-state.ts";
import { day } from "../web/lib/day.ts";

const at = (time: string) => Date.parse(`2026-12-19T${time}Z`);

/** A title, its finished entries as "09:00-10:00", and since when it has been running. */
type Item = [title: string, entries: string[], runningSince?: string];

function stateOf(dayFrom: string, items: Item[]): TimersState {
  const tracked = items.map(([title, spans, runningSince], i) => {
    const entries = spans.map((span) => {
      const [start = "", end = ""] = span.split("-");
      return {
        startedAt: new Date(at(start)).toISOString(),
        endedAt: new Date(at(end)).toISOString(),
      };
    });
    const seconds = entries.map((e) => (Date.parse(e.endedAt) - Date.parse(e.startedAt)) / 1000);
    const todaySeconds = seconds.reduce((sum, n) => sum + n, 0);
    return { item: { id: i, title, group: [], todaySeconds, entries }, runningSince };
  });
  return {
    now: new Date(at("00:00")).toISOString(), // Only the moment given to day() counts.
    dayFrom: new Date(at(dayFrom)).toISOString(),
    todaySeconds: tracked.reduce((sum, { item }) => sum + item.todaySeconds, 0),
    running: tracked.flatMap(({ item, runningSince }) =>
      runningSince ? [{ ...item, startedAt: new Date(at(runningSince)).toISOString() }] : [],
    ),
    items: tracked.flatMap(({ item, runningSince }) =>
      runningSince ? [] : [{ ...item, lastTrackedAt: item.entries.at(-1)?.endedAt ?? null }],
    ),
    groups: [],
  };
}

/** "09:00" for a whole minute, and down to the millisecond for any other moment. */
const time = (ms: number) =>
  new Date(ms)
    .toISOString()
    .slice(11, -1)
    .replace(/:00\.000$/, "");

const spanOf = (dayFrom: string, items: Item[], now: string) => {
  const { start, end } = day(stateOf(dayFrom, items), at(now));
  return `${time(start)}-${time(end)}`;
};

/** Each block as "title start-end", in the order given. */
const blocksOf = (items: Item[], now: string) =>
  day(stateOf("08:00", items), at(now)).blocks.map(
    ({ item, start, end, running, overlaps }) =>
      `${items[item]?.[0]} ${time(start)}-${time(end)}` +
      `${running ? " running" : ""}${overlaps ? " overlaps" : ""}`,
  );

describe("the day's blocks (TIM-V13)", () => {
  it.each<[string, Item[], string, string]>([
    ["from the chosen hour until now", [["Email", ["09:30-10:00"]]], "12:00", "08:00-12:00"],
    ["from the chosen hour when nothing was tracked", [], "12:00", "08:00-12:00"],
    [
      "from an earlier block",
      [
        ["Email", ["09:30-10:00"]],
        ["Walk", ["06:40-07:10"]],
      ],
      "12:00",
      "06:40-12:00",
    ],
    ["from an earlier start of what is timed", [["Email", [], "07:20"]], "12:00", "07:20-12:00"],
    [
      "from the first block while the chosen hour lies ahead",
      [
        ["Email", ["05:00-05:20"]],
        ["Walk", ["04:10-04:30"]],
      ],
      "06:00",
      "04:10-06:00",
    ],
    ["for an hour while it is shorter", [], "08:20", "08:00-09:00"],
    ["for an hour from a first block too", [["Email", [], "06:00"]], "06:20", "06:00-07:00"],
    ["until now once it is longer", [["Email", [], "06:00"]], "07:01", "06:00-07:01"],
  ])("span the day %s", (_, items, now, expected) => {
    expect(spanOf("08:00", items, now)).toBe(expected);
  });

  it("are none while nothing was tracked", () => {
    expect(blocksOf([["Email", []]], "06:00")).toEqual([]);
    expect(blocksOf([["Email", []]], "12:00")).toEqual([]);
  });

  it("are one for each entry and for what is being timed, which grows", () => {
    const items: Item[] = [
      ["Email", ["08:30-09:00", "10:00-10:15"]],
      ["Guitar", ["09:10-09:40"], "11:00"],
    ];

    const finished = ["Email 08:30-09:00", "Guitar 09:10-09:40", "Email 10:00-10:15"];
    expect(blocksOf(items, "11:30")).toEqual([...finished, "Guitar 11:00-11:30 running"]);
    expect(blocksOf(items, "11:30:01")).toEqual([...finished, "Guitar 11:00-11:30:01.000 running"]);
  });

  it.each<[string, Item[], string[]]>([
    [
      "each that starts before an earlier one ended, however many lie between",
      [
        ["Email", ["11:00-11:30", "12:00-12:30"]],
        ["Walk", ["09:30-10:00"]],
        ["Work", ["09:00-12:00"]],
      ],
      [
        "Work 09:00-12:00",
        "Walk 09:30-10:00 overlaps",
        "Email 11:00-11:30 overlaps",
        "Email 12:00-12:30",
      ],
    ],
    [
      "none when one starts as the other ends, as on a switch",
      [
        ["Email", [], "10:00"],
        ["Walk", ["09:00-10:00"]],
      ],
      ["Walk 09:00-10:00", "Email 10:00-13:00 running"],
    ],
    [
      "two that run at once, and an entry made meanwhile",
      [
        ["Guitar", [], "11:00"],
        ["Walk", ["12:00-12:30"]],
        ["Work", [], "10:00"],
      ],
      [
        "Work 10:00-13:00 running",
        "Guitar 11:00-13:00 running overlaps",
        "Walk 12:00-12:30 overlaps",
      ],
    ],
  ])("say which overlap an earlier one: %s", (_, items, expected) => {
    expect(blocksOf(items, "13:00")).toEqual(expected);
  });
});
