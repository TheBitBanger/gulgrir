import { PlayIcon, SquareIcon } from "lucide-react";
import { IconButton } from "@/components/icon-button";
import type { Press } from "@/lib/use-timers";
import type { TimerAction, TrackedItem } from "../../src/timers-state.ts";

interface Props {
  label: string;
  action: TimerAction;
  item: TrackedItem;
  pressed: Press | undefined;
  onPress: (action: TimerAction, item: number) => void;
  className?: string;
}

const ACTIONS = {
  start: { icon: PlayIcon, busyLabel: "Starting…" },
  stop: { icon: SquareIcon, busyLabel: "Stopping…" },
};

export function TimerButton({ label, action, item, pressed, onPress, className }: Props) {
  const { icon, busyLabel } = ACTIONS[action];
  const waiting = pressed !== undefined && pressed.error === undefined;
  const busy = waiting && pressed.item === item.id;
  return (
    <IconButton
      icon={icon}
      solid
      label={busy ? busyLabel : label}
      target={item.title}
      busy={busy}
      disabled={waiting}
      onClick={() => onPress(action, item.id)}
      className={className}
    />
  );
}
