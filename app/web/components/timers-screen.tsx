import { useEffect } from "react";
import { Clock } from "@/components/clock";
import { ItemList } from "@/components/item-list";
import { Menu } from "@/components/menu";
import { duration, hoursAndMinutes, secondsSince, useServerNow } from "@/lib/time";
import { type Shown, useTimers } from "@/lib/use-timers";

const useNow = ({ state, clockOffset }: Shown) =>
  useServerNow(clockOffset, state.running[0]?.startedAt ?? state.now);

function TabTitle(shown: Shown) {
  const now = useNow(shown);
  const [first] = shown.state.running;
  const title = first
    ? `${hoursAndMinutes(secondsSince(first.startedAt, now))} ${first.title}`
    : "Timers · gulgrir";
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}

function TodayTotal(shown: Shown) {
  const now = useNow(shown);
  const { todaySeconds, running } = shown.state;
  const total = running.reduce(
    (sum, item) => sum + secondsSince(item.startedAt, now),
    todaySeconds,
  );
  return (
    <p className="text-sm text-muted-foreground">
      {total > 0 || running.length > 0
        ? `${duration(total)} tracked today`
        : "Nothing tracked today"}
    </p>
  );
}

export function TimersScreen() {
  const { shown, readError, pressed, press } = useTimers();
  return (
    <div className="flex min-h-dvh flex-col sm:grid sm:grid-cols-[minmax(0,1fr)_min(55%,48rem)] sm:grid-rows-[auto_1fr]">
      <header className="z-10 h-14 border-b bg-background sm:sticky sm:top-0 sm:col-span-2">
        <Menu />
      </header>
      {shown && (
        // On a phone it comes after the list but stays in view, so it never covers the last row.
        <section
          aria-label="Now"
          className="sticky bottom-0 z-10 order-last flex max-h-[60dvh] flex-col gap-6 overflow-y-auto border-t bg-card p-4 sm:top-14 sm:order-none sm:h-[calc(100dvh-3.5rem)] sm:max-h-none sm:border-t-0 sm:border-r sm:p-6"
        >
          <TabTitle {...shown} />
          <Clock
            running={shown.state.running}
            clockOffset={shown.clockOffset}
            pressed={pressed}
            onPress={press}
          />
          <div className="mt-auto hidden sm:block">
            <TodayTotal {...shown} />
          </div>
        </section>
      )}
      <main className="flex-1 sm:col-start-2">
        <h1 className="sr-only">Timers</h1>
        <p role="status" className="sr-only">
          {shown?.state.running.map(({ title }) => `Timing ${title}`).join(", ")}
        </p>
        {readError && (
          <p role="alert" className="px-4 pt-3 text-sm text-destructive">
            {readError}
          </p>
        )}
        {shown ? (
          <>
            <h2 className="px-4 pt-4 pb-1 text-sm text-muted-foreground">Last tracked first</h2>
            <ItemList
              items={shown.state.items}
              now={Date.parse(shown.state.now)}
              startLabel={shown.state.running.length > 0 ? "Switch" : "Start"}
              pressed={pressed}
              onPress={press}
            />
          </>
        ) : (
          !readError && <p className="p-4 text-muted-foreground">Loading…</p>
        )}
      </main>
    </div>
  );
}
