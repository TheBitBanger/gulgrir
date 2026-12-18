// What the timers routes answer, in a file of its own so the screen can share it.
export interface TrackedItem {
  id: number;
  title: string;
  group: string[];
  todaySeconds: number;
}

export interface RunningItem extends TrackedItem {
  startedAt: string;
}

export interface IdleItem extends TrackedItem {
  lastTrackedAt: string | null;
}

export interface TimersState {
  now: string;
  todaySeconds: number;
  running: RunningItem[];
  items: IdleItem[];
}

export type TimerAction = "start" | "stop";
