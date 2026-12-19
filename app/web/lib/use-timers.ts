import { useCallback, useEffect, useRef, useState } from "react";
import type { Group, TimerAction, TimersState } from "../../src/timers-state.ts";
import { useServerNow } from "./time.ts";

const READ_EVERY = 30_000;
const RETRY_EVERY = 5_000;
const NO_ANSWER_AFTER = 10_000;
const UNREACHABLE = "The server couldn't be reached. Try again in a moment.";
const RETRYING = "The server couldn't be reached. Trying again…";

/** A pressed button; without an `error`, its answer hasn't arrived yet. */
export interface Press {
  action: TimerAction;
  item: number;
  error?: string;
}

/** A pressed group; without an `error`, its answer hasn't arrived yet. */
export interface GroupPress {
  group: Group["id"];
  open: boolean;
  error?: string;
}

type Answer = { state: TimersState } | { error: string; reached: boolean };

async function ask(path: string, init?: RequestInit): Promise<Answer> {
  try {
    const response = await fetch(path, { ...init, signal: AbortSignal.timeout(NO_ANSWER_AFTER) });
    if (response.status === 401) location.assign("/sign-in?next=/timers");
    const answer = await response.json();
    if (response.ok) return { state: answer };
    if (answer.error) return { error: answer.error, reached: true };
  } catch {
    // No answer, or a proxy's error page in its place.
  }
  return { error: UNREACHABLE, reached: false };
}

const send = (action: string, body: unknown) =>
  ask(`/api/timers/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

/** What the server last told, and how far its clock is ahead of this device's. */
export interface Shown {
  state: TimersState;
  clockOffset: number;
}

/** The server's time, with each second of the clock. */
export const useNow = ({ state, clockOffset }: Shown) =>
  useServerNow(clockOffset, state.running[0]?.startedAt ?? state.now);

type Opened = Map<Group["id"], boolean>;

const withOpened = (state: TimersState, opened: Opened): TimersState => ({
  ...state,
  groups: state.groups.map((group) => ({ ...group, open: opened.get(group.id) ?? group.open })),
});

const tookEffect = ({ action, item }: Press, { running }: TimersState) =>
  (action === "start") === running.some(({ id }) => id === item);

export function useTimers() {
  const [shown, setShown] = useState<Shown>();
  const [readError, setReadError] = useState("");
  const [pressed, setPressed] = useState<Press>();
  const [groupPresses, setGroupPresses] = useState<GroupPress[]>([]);
  const groupQueues = useRef(new Map<Group["id"], Promise<void>>());
  const waiting = useRef(false);
  const lastRequest = useRef(0);
  // What the answer to the last request may have missed.
  const openedSince = useRef<Opened>(new Map());

  const show = useCallback((state: TimersState) => {
    setShown({
      state: withOpened(state, openedSince.current),
      clockOffset: Date.parse(state.now) - Date.now(),
    });
    setReadError("");
    setPressed((press) => (press && tookEffect(press, state) ? undefined : press));
    setGroupPresses((presses) =>
      presses.filter(
        ({ group, open, error }) =>
          !error || state.groups.some(({ id, open: isOpen }) => id === group && isOpen !== open),
      ),
    );
  }, []);

  const read = useCallback(async () => {
    if (waiting.current) return;
    const request = ++lastRequest.current;
    openedSince.current.clear();
    const answer = await ask("/api/timers");
    // What was read before a press would undo on screen what the press did.
    if (request !== lastRequest.current) return;
    if ("state" in answer) show(answer.state);
    else setReadError(answer.reached ? answer.error : RETRYING);
  }, [show]);

  const press = async (action: TimerAction, item: number) => {
    if (waiting.current) return;
    waiting.current = true;
    lastRequest.current++;
    openedSince.current.clear();
    setPressed({ action, item });
    const answer = await send(action, { item });
    waiting.current = false;
    if ("state" in answer) {
      setPressed(undefined);
      show(answer.state);
    } else {
      setPressed({ action, item, error: answer.error });
      if (!answer.reached) read();
    }
  };

  const pressGroup = (group: Group["id"], open: boolean) => {
    const change = { group, open };
    setGroupPresses((presses) => [...presses.filter((other) => other.group !== group), change]);
    const sendInTurn = async () => {
      await groupQueues.current.get(group);
      const answer = await send(open ? "open" : "close", { group });
      const failed = "error" in answer;
      if (!failed) {
        openedSince.current.set(group, open);
        setShown(
          (last) => last && { ...last, state: withOpened(last.state, new Map([[group, open]])) },
        );
      }
      setGroupPresses((presses) =>
        failed
          ? presses.map((other) => (other === change ? { ...change, error: answer.error } : other))
          : presses.filter((other) => other !== change),
      );
      if (failed && !answer.reached) read();
    };
    groupQueues.current.set(group, sendInTurn());
  };

  const readInView = useCallback(() => {
    if (document.visibilityState === "visible") read();
  }, [read]);

  useEffect(() => {
    read();
    document.addEventListener("visibilitychange", readInView);
    return () => document.removeEventListener("visibilitychange", readInView);
  }, [read, readInView]);

  const readEvery = readError ? RETRY_EVERY : READ_EVERY;
  useEffect(() => {
    const timer = setInterval(readInView, readEvery);
    return () => clearInterval(timer);
  }, [readInView, readEvery]);

  const pending = groupPresses.filter(({ error }) => !error);
  return {
    shown: shown && {
      ...shown,
      state: withOpened(shown.state, new Map(pending.map(({ group, open }) => [group, open]))),
    },
    readError,
    pressed,
    press,
    groupPresses,
    pressGroup,
  };
}
