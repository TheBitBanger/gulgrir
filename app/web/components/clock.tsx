import { ItemLabel } from "@/components/item-label";
import { TimerButton } from "@/components/timer-button";
import { secondsSince, timeOfDay, useServerNow, withSeconds } from "@/lib/time";
import type { Press } from "@/lib/use-timers";
import type { Group, RunningItem, TimerAction } from "../../src/timers-state.ts";

interface Props {
  groups: Group[];
  clockOffset: number;
  pressed: Press | undefined;
  onPress: (action: TimerAction, item: number) => void;
}

function RunningTimer({ item, groups, clockOffset, ...press }: Props & { item: RunningItem }) {
  const now = useServerNow(clockOffset, item.startedAt);
  return (
    <li className="flex flex-col gap-2 lg:gap-4">
      <ItemLabel
        item={item}
        detail={`Since ${timeOfDay(item.startedAt, now)}`}
        groups={groups}
        pressed={press.pressed}
        titleClassName="lg:text-2xl"
      />
      <div className="flex items-center justify-between gap-4">
        <span
          role="timer"
          className="text-4xl font-semibold tracking-tight text-running tabular-nums lg:text-[clamp(2.25rem,18cqi,6rem)]"
        >
          {withSeconds(secondsSince(item.startedAt, now))}
        </span>
        <TimerButton {...press} label="Stop" action="stop" item={item} className="size-14" />
      </div>
    </li>
  );
}

/** What is being timed. On a wide screen, the clock grows with the width it is given. */
export function Clock({ running, ...props }: Props & { running: RunningItem[] }) {
  if (running.length === 0) {
    return (
      <div>
        <p className="text-lg">Nothing is being timed</p>
        <p className="text-sm text-muted-foreground">Start an item and its clock appears here.</p>
      </div>
    );
  }
  return (
    <div className="@container">
      <ul className="flex flex-col gap-5 lg:gap-12">
        {running.map((item) => (
          <RunningTimer key={item.id} item={item} {...props} />
        ))}
      </ul>
    </div>
  );
}
