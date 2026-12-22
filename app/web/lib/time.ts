import { useEffect, useState } from "react";

const UNITS = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
] as const;

const relative = new Intl.RelativeTimeFormat("en");

const pad = (n: number) => String(n).padStart(2, "0");

export const secondsSince = (start: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(start)) / 1000));

/** "1:02", and "1:02:03" with its seconds. */
export const hoursAndMinutes = (seconds: number) =>
  `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}`;
export const withSeconds = (seconds: number) =>
  `${hoursAndMinutes(seconds)}:${pad(Math.floor(seconds) % 60)}`;

export function duration(seconds: number): string {
  if (seconds < 60) return "<1 min";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(" ");
}

export function ago(time: string, now: number): string {
  const seconds = secondsSince(time, now);
  const [unit, length] = UNITS.find(([, length]) => seconds >= length) ?? [];
  return unit ? relative.format(-Math.floor(seconds / length), unit) : "just now";
}

/** The time of day on this device, with the weekday when that isn't the day of `now`, if given. */
export function timeOfDay(time: string | number, now = time): string {
  const date = new Date(time);
  const isToday = date.toDateString() === new Date(now).toDateString();
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    ...(!isToday && { weekday: "short" }),
  });
}

/**
 * The server's time, renewed whenever another second has passed since `start`. `clockOffset` is
 * how far the server's clock is ahead of this device's.
 */
export function useServerNow(clockOffset: number, start: string): number {
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = Date.now() + clockOffset;
      setNow(now);
      timer = setTimeout(tick, 1000 - ((now - Date.parse(start)) % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, [start, clockOffset]);
  return now;
}
