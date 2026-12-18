# Time tracking design

Contracts and Verification bind; Structure describes the code as built.

The new app has the timers screen. Everything else about time (correcting entries, adding past
time, groups, goals, the dashboard) is still Django's.

## Contracts

### Timers

Both apps run the same timers in Django's tables
([0013](../decisions/0013-the-new-app-runs-timers-in-djangos-tables.md)). Every request needs a
[signed-in user](../accounts/design.md#sessions-shared-with-django) and touches only that user's
items.

| Serves        | Contract |
| ------------- | -------- |
| TIM-6, TIM-7  | `GET /api/timers` answers 200 with the **timers state**: `{ "now": time, "todaySeconds": n, "running": [{ "id", "title", "group", "todaySeconds", "startedAt" }], "items": [{ "id", "title", "group", "todaySeconds", "lastTrackedAt" }] }`. Times are ISO 8601 in UTC, from the server's clock. |
| TIM-7         | `items` holds every item that isn't running, whatever its shelf, so a finished one can be picked up again. The last one tracked comes first, by when its newest entry ended, and an item sinks as others are used; items never tracked come last, by title, with `lastTrackedAt` null. |
| TIM-2, TIM-6  | `group` is the item's place in the user's default layout, outermost group first, such as `["Work", "Reading"]`, and empty when it has none, also for an item the layout ignores. The default layout is the one the old app uses: the user's choice, or else their first. |
| TIM-1         | `todaySeconds` counts finished entries as the old dashboard does: whole entries that ended today, where a day starts at the user's cutoff in the user's time zone. The screen adds what is running. Each item's time is in whole seconds, rounded down, and the total is their sum, items the layout ignores included. |
| TIM-6         | `title` is the one the old app shows: a project's own, or "(untitled project)"; for anything else its library title, or "(untitled)". |
| TIM-10, TIM-11 | `POST /api/timers/start` with `{ "item": id }` starts that item and ends every other running one, all at one moment, so no time is lost or counted twice. An item already running keeps its start. |
| TIM-1, TIM-10 | `POST /api/timers/stop` with `{ "item": id }` ends that item. Stopping one that isn't running changes nothing. |
| TIM-1         | Ending a timer clears its start and adds one entry of the kind Django adds, a `revisited` event with start, end and duration. Both happen or neither does. |
| TIM-12        | Start and stop answer 200 with the timers state after the change, so a repeated press, or a retry after a lost answer, is harmless and shows what is true. |
| TIM-11, TIM-12 | Requests made at the same moment from two devices are carried out one after the other: whichever comes last is the one running. |
| ACC-1         | An item that doesn't exist or belongs to someone else answers 404 with `{ "error": "That item doesn't exist." }`, and nothing changes. |
| ACC-3         | A start or stop that isn't `application/json` is refused with 415, and a body of another shape with 400, as at sign-in. An `item` that isn't a positive whole number JavaScript holds exactly is another shape. |
| TIM-12        | When the server fails, the answer is 500 with the same `error` as at sign-in, the log gets one line with the cause, and nothing changes. |

### The timers screen

| Serves        | Contract |
| ------------- | -------- |
| TIM-5, TIM-6  | `GET /timers` serves the screen. What is being timed is always in view with its title, group, start time, a clock counting hours, minutes and seconds, and a Stop button: beside the list on a wide screen, and fixed at the bottom on a phone. |
| TIM-7         | The list shows each item's title, its group, and today's time, or how long ago it was last tracked when there is none today. Its button is named Start, or Switch while something is running. One press is enough. |
| TIM-5         | The buttons are icons. A button's name shows on mouseover, and a screen reader hears it with the item's title. |
| TIM-6         | The browser tab's title shows the running time, in hours and minutes, and the item. |
| TIM-6, TIM-10 | The clock is worked out from the start time and the server's clock, so a sleeping tab or a wrong device clock doesn't change it. The screen reads the state again when it comes back into view and every 30 seconds while it is in view, so it follows what other devices and the old app do. |
| TIM-11        | When the old app has left several timers running, all of them are shown, each with its own Stop. |
| TIM-12        | A pressed button shows a spinner and is named Starting or Stopping, and no other can be pressed until the answer arrives. The screen changes only when the server confirms. When it refuses, its `error` appears on the item pressed. When no answer comes within 10 seconds, the item says the server couldn't be reached, and the screen keeps reading the state until it gets one. |
| ACC-5         | An answer of 401 leads to `/sign-in` with `next` set to `/timers`. |
| SYS-11        | Until a feature moves, the old app is one press away: a title opens the item's page, and the menu has Items (`/my/items/`) and Time (`/my/time/`). Every signed-in page of the old app has a Timers link to `/timers`. |

## Structure

| Piece                     | Does |
| ------------------------- | ---- |
| `app/src/timers.ts`       | The three routes: what they accept and answer. |
| `app/src/timers-state.ts` | The shape of the timers state, shared with the screen. |
| `app/src/db/timers.ts`    | The queries. A change runs in one transaction that first locks the user's own row, which puts one person's presses in order; then it locks the items it changes, as Django does. |
| `app/web/`                | The screen, from three components: the menu, the clock and the list. |

A timer is only a start time on the item, kept in the database. Nothing has to keep running for
it to count, which is why it survives a closed app or a restarted server.

### Growth

The screen grows into a view of the day: today's entries drawn as blocks beside the same clock
and list, each block leading to its correction. Goals go next to the clock. The clock and the
list are therefore components that know nothing of where they sit, and the day's entries will
be a route of their own. Nothing more is built for that now.

## Not yet designed

| Requirement | Signal that brings it back |
| ----------- | -------------------------- |
| TIM-9, and TIM-1 after the fact, in the new app | Correcting time in the old app becomes a nuisance |
| TIM-3, and goals in TIM-5 | The timers screen has proven itself in daily use |
| The view of the day in TIM-4 and TIM-6 | Entries can be corrected in the new app |
| TIM-13, which needs the installed app | The timers screen is installed on a phone |
| TIM-4, TIM-8 | The time dashboard moves |
| TIM-5 for filters, and finding an item by name | Scrolling the list becomes a nuisance |

## Verification

Tests not named `smoke` are in `app/test/timers.test.ts` and run against a disposable PostgreSQL
database that Django's migrations created.

| ID     | Serves                | Method        | Check |
| ------ | --------------------- | ------------- | ----- |
| TIM-V1 | TIM-1, TIM-11         | test          | "starting an item ends the one before it (TIM-V1)": the entry ends exactly when the new timer starts; two timers left by the old app both end; stopping adds one entry and clears the start. |
| TIM-V2 | TIM-11, TIM-12        | test          | "repeated and simultaneous presses do no harm (TIM-V2)": starting the running item keeps its start; a second stop adds no entry; several items started at once leave one running and no overlapping entries. |
| TIM-V3 | TIM-2, TIM-6, TIM-7   | test          | "lists what can be started (TIM-V3)": every item that isn't running, finished ones included, and their order; groups from the default layout; today's time around a 03:00 cutoff in a time zone other than UTC. |
| TIM-V4 | ACC-1, ACC-3, TIM-12  | test          | "touches only the user's own items (TIM-V4)": another user's item is never listed, and starting or stopping it answers 404 and changes nothing. "refuses what is not a JSON request (TIM-V4)": nothing changes either. |
| TIM-V5 | TIM-1, TIM-10, SYS-11 | test          | smoke: "a timer started in one app stops in the other (TIM-V5)": started on the new app and stopped through Django, and the reverse; each gives one entry. |
| TIM-V6 | TIM-5, TIM-6, TIM-7, TIM-10, TIM-11, TIM-12, SYS-11 | demonstration | Once, on the dev stack, at desktop and phone width: start, switch and stop; the clock, the list and the tab's title follow. Start on one window and see it on another within 30 seconds. Start two timers in the old app; both show, and starting an item ends both. With a timer running, restart the container; the clock still counts from the original start. Stop the container and press Start; the item says the server couldn't be reached, and the screen recovers once it is back. Follow every link between the two apps. |
| TIM-V7 | TIM-1, TIM-10, TIM-12 | test          | "a change that fails loses nothing (TIM-V7)": when the entry can't be written, start and stop answer 500 with the contract's message, log one line with the cause, and leave the timer running from its original start. The same holds when the database connection is lost halfway, and the next press works. |
