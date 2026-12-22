import type { ReactNode } from "react";
import { ItemLabel } from "@/components/item-label";
import { TimerButton } from "@/components/timer-button";
import { ago, duration } from "@/lib/time";
import type { Press } from "@/lib/use-timers";
import type { Group, IdleItem, TimerAction } from "../../src/timers-state.ts";

interface Props {
  items: IdleItem[];
  groups: Group[];
  now: number;
  startLabel: "Start" | "Switch";
  pressed: Press | undefined;
  onPress: (action: TimerAction, item: number) => void;
}

function trackedTime({ todaySeconds, lastTrackedAt }: IdleItem, now: number): ReactNode {
  if (todaySeconds > 0) {
    return <span className="text-foreground">{duration(todaySeconds)} today</span>;
  }
  return lastTrackedAt ? ago(lastTrackedAt, now) : "never tracked";
}

/** What can be started. */
export function ItemList({ items, groups, now, startLabel, ...press }: Props) {
  if (items.length === 0) {
    return (
      <p className="p-4 text-muted-foreground">
        Nothing else to start.{" "}
        <a href="/my/items/" className="text-primary hover:underline">
          Add items
        </a>
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border/55">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50">
          <ItemLabel
            item={item}
            detail={trackedTime(item, now)}
            groups={groups}
            pressed={press.pressed}
          />
          <TimerButton {...press} label={startLabel} action="start" item={item} />
        </li>
      ))}
    </ul>
  );
}
