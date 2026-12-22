import { useEffect } from "react";
import { Clock } from "@/components/clock";
import { ItemList } from "@/components/item-list";
import { Menu } from "@/components/menu";
import { Today } from "@/components/today";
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

export function TimersScreen() {
  const { shown, readError, pressed, press, groupPresses, pressGroup } = useTimers();
  return (
    <div className="flex min-h-dvh flex-col sm:grid sm:grid-cols-[minmax(0,1fr)_min(55%,48rem)] sm:grid-rows-[auto_1fr]">
      <header className="z-10 h-14 border-b bg-background sm:sticky sm:top-0 sm:col-span-2">
        <Menu />
      </header>
      {shown && (
        // One panel on a wide screen. On a phone it dissolves, and each part finds its own place.
        <div className="contents sm:sticky sm:top-14 sm:flex sm:h-[calc(100dvh-3.5rem)] sm:flex-col sm:gap-8 sm:overflow-y-auto sm:border-r sm:bg-card sm:p-6">
          <TabTitle {...shown} />
          {/* On a phone it comes after the list but stays in view, so it never covers the last row. */}
          <section
            aria-label="Now"
            className="sticky bottom-0 z-10 order-last max-h-[60dvh] overflow-y-auto border-t bg-card p-4 sm:static sm:order-none sm:max-h-none sm:shrink-0 sm:overflow-visible sm:border-t-0 sm:p-0"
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
            className="border-b p-4 sm:-mx-6 sm:-mb-6 sm:min-h-48 sm:overflow-y-auto sm:border-b-0 sm:px-6 sm:pt-0 sm:pb-6"
          >
            <Today {...shown} presses={groupPresses} onPress={pressGroup} />
          </section>
        </div>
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
