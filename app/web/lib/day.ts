import type { TimersState } from "../../src/timers-state.ts";

const HOUR = 3_600_000;

/** A stretch of tracked time. Every moment is in milliseconds. */
export interface Block {
  item: number;
  title: string;
  group: string[];
  start: number;
  end: number;
  running: boolean;
  /** How many blocks lie under it, each on top of the one before. */
  overlaps: number;
}

export interface Day {
  start: number;
  end: number;
  /** In order of their start. */
  blocks: Block[];
}

/** The day as it went until `now`. */
export function day({ dayFrom, items, running }: TimersState, now: number): Day {
  const tracked = [
    ...[...items, ...running].flatMap(({ entries, ...item }) =>
      entries.map(({ startedAt, endedAt }) => ({
        item,
        start: Date.parse(startedAt),
        end: Date.parse(endedAt),
        running: false,
      })),
    ),
    ...running.map((item) => {
      const start = Date.parse(item.startedAt);
      return { item, start, end: Math.max(start, now), running: true };
    }),
  ].sort((a, b) => a.start - b.start);

  const blocks: Block[] = [];
  for (const { item, ...block } of tracked) {
    const under = blocks.filter(({ end }) => end > block.start);
    blocks.push({
      item: item.id,
      title: item.title,
      group: item.group,
      ...block,
      overlaps: Math.max(0, ...under.map(({ overlaps }) => overlaps + 1)),
    });
  }

  const start = Math.min(now, Date.parse(dayFrom), ...blocks.map((block) => block.start));
  return { start, end: Math.max(now, start + HOUR), blocks };
}
