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
    <li className="flex flex-col gap-2 @md:gap-4">
      <ItemLabel
        item={item}
        detail={`Since ${timeOfDay(item.startedAt, now)}`}
        groups={groups}
        pressed={press.pressed}
        titleClassName="@md:text-2xl"
      />
      <div className="flex items-center justify-between gap-4 @md:justify-start @md:gap-8">
        <span
          role="timer"
          className="text-4xl font-semibold tracking-tight text-running tabular-nums @md:text-6xl @2xl:text-8xl"
        >
          {withSeconds(secondsSince(item.startedAt, now))}
        </span>
        <TimerButton
          {...press}
          label="Stop"
          action="stop"
          item={item}
          className="size-14 @md:size-16 @2xl:size-20"
        />
      </div>
    </li>
  );
}

/** What is being timed. It arranges itself by the width it is given. */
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
      <ul className="flex flex-col gap-5 @md:gap-12">
        {running.map((item) => (
          <RunningTimer key={item.id} item={item} {...props} />
        ))}
      </ul>
    </div>
  );
}
