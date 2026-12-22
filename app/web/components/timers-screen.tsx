import { cn } from "cn";
import { useEffect } from "react";
import { Clock } from "@/components/clock";
import { Day } from "@/components/day";
import { ItemList } from "@/components/item-list";
import { Menu } from "@/components/menu";
import { Today } from "@/components/today";
import { day } from "@/lib/day";
import { hoursAndMinutes, secondsSince } from "@/lib/time";
import { type Shown, useNow, useTimers } from "@/lib/use-timers";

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

function DayUntilNow(shown: Shown) {
  const now = useNow(shown);
  return <Day {...day(shown.state, now)} now={now} groups={shown.state.groups} />;
}

// On a wide screen, it stays in view beside the list.
const PANEL =
  "lg:sticky lg:top-14 lg:row-start-2 lg:h-[calc(100dvh-3.5rem)] lg:overflow-y-auto lg:border-r lg:bg-card lg:p-6";

export function TimersScreen() {
  const { shown, readError, pressed, press, groupPresses, pressGroup } = useTimers();
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
      <header className="z-10 h-14 border-b bg-background lg:sticky lg:top-0 lg:col-span-3">
        <Menu />
      </header>
      {shown && (
        <>
          <TabTitle {...shown} />
          {/* On a phone it dissolves, and each part finds its own place. */}
          <div className={cn("contents lg:col-start-2 lg:flex lg:flex-col lg:gap-8", PANEL)}>
            {/* On a phone it comes after the list but stays in view, so it never covers the last row. */}
            <section
              aria-label="Now"
              className="sticky bottom-0 z-10 order-last max-h-[60dvh] overflow-y-auto border-t bg-card p-4 lg:static lg:order-none lg:max-h-none lg:shrink-0 lg:overflow-visible lg:border-t-0 lg:p-0"
            >
              <Clock
                running={shown.state.running}
                groups={shown.state.groups}
                clockOffset={shown.clockOffset}
                pressed={pressed}
                onPress={press}
              />
            </section>
            {/* On a wide screen it scrolls by itself, so the clock stays in view. */}
            <section
              aria-label="Today"
              className="border-b p-4 lg:-mx-6 lg:-mb-6 lg:min-h-48 lg:overflow-y-auto lg:border-b-0 lg:px-6 lg:pt-0 lg:pb-6"
            >
              <Today {...shown} presses={groupPresses} onPress={pressGroup} />
            </section>
          </div>
          <section
            aria-label="The day"
            className={cn("border-b px-4 py-2 lg:col-start-1 lg:border-b-0", PANEL)}
          >
            <DayUntilNow {...shown} />
          </section>
        </>
      )}
      <main className="flex-1 lg:col-start-3 lg:row-start-2">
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
              groups={shown.state.groups}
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
