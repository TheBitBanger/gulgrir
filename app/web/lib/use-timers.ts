import { useCallback, useEffect, useRef, useState } from "react";
import type { TimerAction, TimersState } from "../../src/timers-state.ts";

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

/** What the server last told, and how far its clock is ahead of this device's. */
export interface Shown {
  state: TimersState;
  clockOffset: number;
}

const tookEffect = ({ action, item }: Press, { running }: TimersState) =>
  (action === "start") === running.some(({ id }) => id === item);

export function useTimers() {
  const [shown, setShown] = useState<Shown>();
  const [readError, setReadError] = useState("");
  const [pressed, setPressed] = useState<Press>();
  const waiting = useRef(false);
  const lastRequest = useRef(0);

  const show = useCallback((state: TimersState) => {
    setShown({ state, clockOffset: Date.parse(state.now) - Date.now() });
    setReadError("");
    setPressed((press) => (press && tookEffect(press, state) ? undefined : press));
  }, []);

  const read = useCallback(async () => {
    if (waiting.current) return;
    const request = ++lastRequest.current;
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
    setPressed({ action, item });
    const answer = await ask(`/api/timers/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ item }),
    });
    waiting.current = false;
    if ("state" in answer) {
      setPressed(undefined);
      show(answer.state);
    } else {
      setPressed({ action, item, error: answer.error });
      if (!answer.reached) read();
    }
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

  return { shown, readError, pressed, press };
}
