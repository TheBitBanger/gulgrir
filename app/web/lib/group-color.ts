import type { Group } from "../../src/timers-state.ts";

const COLORS = [
  "text-group-1",
  "text-group-2",
  "text-group-3",
  "text-group-4",
  "text-group-5",
  "text-group-6",
];

/** The color of an outermost group and everything inside it, or of what is in no group. */
export function groupColor(groups: Group[], outermost: string | undefined): string {
  const place = groups
    .filter(({ path }) => path.length === 1)
    .findIndex(({ path }) => path[0] === outermost);
  return COLORS[place % COLORS.length] ?? "text-muted-foreground";
}
