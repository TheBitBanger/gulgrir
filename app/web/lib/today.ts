import type { TimersState, TrackedItem } from "../../src/timers-state.ts";
import { secondsSince } from "./time.ts";

interface ItemRow {
  item: number;
  name: string;
  seconds: number;
  running: boolean;
}

export interface GroupRow {
  group: number | null;
  name: string;
  seconds: number;
  running: boolean;
  open: boolean;
  /** Empty when closed. */
  rows: TodayRow[];
}

export type TodayRow = ItemRow | GroupRow;

type Tracked = TrackedItem & { seconds: number; running: boolean };

const total = (parts: { seconds: number }[]) =>
  parts.reduce((sum, { seconds }) => sum + seconds, 0);

/** Today's time at `now`, in milliseconds: the total, and the rows under it. */
export function today(
  { items, running, groups }: TimersState,
  now: number,
): { seconds: number; rows: TodayRow[] } {
  const tracked: Tracked[] = [
    ...items
      .filter(({ todaySeconds }) => todaySeconds > 0)
      .map((item) => ({ ...item, seconds: item.todaySeconds, running: false })),
    ...running.map((item) => ({
      ...item,
      seconds: item.todaySeconds + secondsSince(item.startedAt, now),
      running: true,
    })),
  ];

  const groupRow = (path: string[], name: string, inside: Tracked[]): GroupRow => {
    const group = groups.find((group) => JSON.stringify(group.path) === JSON.stringify(path));
    const open = group?.open ?? false;
    return {
      group: group?.id ?? null,
      name,
      seconds: total(inside),
      running: inside.some(({ running }) => running),
      open,
      rows: open ? rowsIn(path, inside) : [],
    };
  };

  const rowsIn = (path: string[], inside: Tracked[]): TodayRow[] => {
    const parts = Map.groupBy(inside, ({ group }) => group[path.length]);
    return [...parts]
      .flatMap<TodayRow>(([name, part]) =>
        name === undefined
          ? part.map(({ id, title, seconds, running }) => ({
              item: id,
              name: title,
              seconds,
              running,
            }))
          : groupRow([...path, name], name, part),
      )
      .sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name));
  };

  const grouped = tracked.filter(({ group }) => group.length > 0);
  const loose = tracked.filter(({ group }) => group.length === 0);
  return {
    seconds: total(tracked),
    rows:
      grouped.length > 0 && loose.length > 0
        ? [...rowsIn([], grouped), groupRow([], "No group", loose)]
        : rowsIn([], tracked),
  };
}
