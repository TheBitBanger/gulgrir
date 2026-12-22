// What the timers routes answer, in a file of its own so the screen can share it.
export interface Entry {
  startedAt: string;
  endedAt: string;
}

export interface TrackedItem {
  id: number;
  title: string;
  group: string[];
  todaySeconds: number;
  /** Oldest first. */
  entries: Entry[];
}

export interface RunningItem extends TrackedItem {
  startedAt: string;
}

export interface IdleItem extends TrackedItem {
  lastTrackedAt: string | null;
}

/** A group of the default layout, or, with no id and an empty path, the items in no group. */
export interface Group {
  id: number | null;
  path: string[];
  open: boolean;
}

export interface TimersState {
  now: string;
  dayFrom: string;
  todaySeconds: number;
  running: RunningItem[];
  items: IdleItem[];
  groups: Group[];
}

export type TimerAction = "start" | "stop";
