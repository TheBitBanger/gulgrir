# Time tracking design

Contracts and Verification bind; Structure describes the code as built.

The new app has the timers screen, with today's time by group and the day as it went.
Everything else about time (correcting entries, adding past time, arranging groups, goals, the
dashboard) is still Django's.

## Contracts

### Timers

Both apps run the same timers in Django's tables
([0013](../decisions/0013-the-new-app-runs-timers-in-djangos-tables.md)). Every request needs a
[signed-in user](../accounts/design.md#sessions-shared-with-django) and touches only that user's
items.

| Serves        | Contract |
| ------------- | -------- |
| TIM-6, TIM-7  | `GET /api/timers` answers 200 with the **timers state**: `{ "now": time, "todaySeconds": n, "running": [{ "id", "title", "group", "todaySeconds", "startedAt" }], "items": [{ "id", "title", "group", "todaySeconds", "lastTrackedAt" }], "groups": [{ "id", "path", "open" }] }`. Times are ISO 8601 in UTC, from the server's clock. |
| TIM-7         | `items` holds every item that isn't running, whatever its shelf, so a finished one can be picked up again. The last one tracked comes first, by when its newest entry ended, and an item sinks as others are used; items never tracked come last, by title, with `lastTrackedAt` null. |
| TIM-2, TIM-6  | `group` is the item's place in the user's default layout, outermost group first, such as `["Work", "Reading"]`, and empty when it has none, also for an item the layout ignores. The default layout is the one the old app uses: the user's choice, or else their first. |
| TIM-1         | `todaySeconds` counts finished entries as the old dashboard does: whole entries that ended today, where a day starts at the user's cutoff in the user's time zone. The screen adds what is running. Each item's time is in whole seconds, rounded down, and the total is their sum, items the layout ignores included. |
| TIM-6         | `title` is the one the old app shows: a project's own, or "(untitled project)"; for anything else its library title, or "(untitled)". |
| TIM-16        | `groups` holds every group of the default layout, the oldest first, with `path` in the form of an item's `group`, so a path tells which group an item is in. It ends with one more, whose `path` is empty: the items in no group. A user without a layout has no groups at all. `open` says whether the user left it open, and starts as false. |
| TIM-16        | `POST /api/timers/open` and `POST /api/timers/close` with `{ "group": id }` keep a group open or closed, on every device. The `id` is the one in `groups`; for the items in no group it is null. Both answer 200 with the timers state after the change, and repeating one changes nothing. |
| TIM-10, TIM-11 | `POST /api/timers/start` with `{ "item": id }` starts that item and ends every other running one, all at one moment, so no time is lost or counted twice. An item already running keeps its start. |
| TIM-1, TIM-10 | `POST /api/timers/stop` with `{ "item": id }` ends that item. Stopping one that isn't running changes nothing. |
| TIM-1         | Ending a timer clears its start and adds one entry of the kind Django adds, a `revisited` event with start, end and duration. Both happen or neither does. |
| TIM-12        | Start and stop answer 200 with the timers state after the change, so a repeated press, or a retry after a lost answer, is harmless and shows what is true. |
| TIM-11, TIM-12 | Requests made at the same moment from two devices are carried out one after the other: whichever comes last is the one running. |
| ACC-1         | An item that doesn't exist or belongs to someone else answers 404 with `{ "error": "That item doesn't exist." }`, and nothing changes. |
| ACC-1         | Opening or closing a group that doesn't exist, belongs to someone else or isn't in the default layout answers 404 with `{ "error": "That group doesn't exist." }`, and nothing changes. |
| ACC-3         | A start, stop, open or close that isn't `application/json` is refused with 415, and a body of another shape with 400, as at sign-in. An `item` or `group` that isn't a positive whole number JavaScript holds exactly is another shape, except a null `group`. |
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
| TIM-14        | Today's time stands under the clock on a wide screen, and above the list on a phone, where it scrolls away with the list. It gives the day's total first, or says that nothing was tracked today. |
| TIM-14, TIM-16 | Under the total is one row per group used today, with its name and its time. A group's time is that of everything inside it, at any depth. A group that is open shows the groups and the items directly in it, the same way, down to single items. Whatever has no time today and isn't being timed has no row. |
| TIM-14        | The items in no group come last, together, as a group named "No group". They include those the layout ignores and those it leaves at its top level. When none of today's items has a group, the items stand directly under the total. |
| TIM-14        | At each level the most time comes first, and equal times go by name. What is being timed counts as it runs, so its groups and the total grow with it, and it and its groups carry a mark. |
| TIM-14        | One bar, under the total, shows how the day is divided. Its segments are the outermost rows, in the same order and colours, and a square on each of those rows shows its colour. A screen reader skips the bar, because the rows say the same. |
| TIM-14        | A row's time stands at its end, with hours and minutes each in a column of their own, and dots lead to it from the name. A long name wraps and is never cut short; its lines sit closer together than two rows do. Each time is rounded down on its own, so a group can show a minute or so more than its rows add up to, and less than a minute shows as "<1 min". |
| TIM-14, SYS-7 | On a phone, today's time has the same background as the list. |
| TIM-6, TIM-7, TIM-14 | Colour means group: a group's name has its group's colour wherever the screen shows it, and an item's title is white. An outermost group's colour goes by its place among the outermost ones in `groups`, whatever was tracked, and everything inside it shares it. There are six, and then they repeat. What is in no group is grey. |
| TIM-16        | Pressing a group's row opens or closes it at once, without waiting for the server, and several can be pressed in a row. When the server doesn't keep the change, the group goes back to how it was and says so. |
| SYS-11        | Until a feature moves, the old app is one press away: a title opens the item's page, and the menu has Items (`/my/items/`) and Time (`/my/time/`). Every signed-in page of the old app has a Timers link to `/timers`. |

### The day as it went

Here and in the contracts above, a wide screen is at least 1024 pixels wide. Anything narrower
gets the phone's arrangement.

| Serves        | Contract |
| ------------- | -------- |
| TIM-15        | The timers state also holds `dayFrom`, the moment the day is shown from, and on every item, running or not, `entries`: `[{ "startedAt", "endedAt" }]`, oldest first. They are the entries its `todaySeconds` counts, whole, so one that began before the user's day did keeps its own start. |
| TIM-15        | `dayFrom` is the first time the hour they chose comes around once the user's day has started, that moment included, in their time zone. It can still lie ahead. |
| TIM-15        | They choose that hour on the old app's Time settings page, next to the day cutoff, as "Show my day from". It is 08:00 until they do. Saving the form with anything there that isn't a time of day is refused with a message, and saves none of it. |
| TIM-15        | The day has one block for each entry and for whatever is being timed, placed and sized to scale by when it started and ended. What is being timed ends now, so it grows. Where nothing was tracked there is nothing. |
| TIM-15        | It runs until now, from `dayFrom` or from the first block when that is earlier. While `dayFrom` lies ahead and nothing was tracked, it is empty. It fills the height it has. While it is less than an hour long it is drawn as a whole hour, and what comes after now is empty. Lines mark whole hours, as many as fit, and one marks now. Times of day are the device's, as in the clock. |
| TIM-14, TIM-15 | A block has its group's colour. It names its item, with its times and how long it took, as far as they fit; one too thin for words stays wide enough to point at. Of two that overlap, the one that started later lies on top and leaves an edge of the other in view. |
| TIM-15        | A line above the day tells when the first timer started, or that there is none yet. Pointing at a block, or focusing it, shows its item, its times and how long it took there instead, and pressing it keeps them there. A long title is cut short in that line; the times never are. A screen reader gets the blocks as a list of buttons that say the same. |
| TIM-9, SYS-11 | The title in that line opens the item's page in the old app, where a wrong time is corrected. |
| TIM-15        | A magnifier beside that line makes an hour nine rem high, scrolled to now, and pressing it again shows the whole day. It always keeps its place, and can't be pressed while the day already shows at that size or larger. The day always opens whole. |
| TIM-5, TIM-15 | On a wide screen the day, the clock with today's time, and the list stand side by side, in that order, a third each. The first two stay in view and scroll by themselves, and the clock grows with its panel. |
| TIM-15, SYS-7 | On a phone the day comes between today's time and the list, as that one line, closed each time the screen opens. Pressing its name opens it and closes it again. The magnifier can't be pressed while it is closed. Looked at closer, the day scrolls inside the same height, so the list doesn't move away. |

## Structure

| Piece                     | Does |
| ------------------------- | ---- |
| `app/src/timers.ts`       | The routes: what they accept and answer. |
| `app/src/timers-state.ts` | The shape of the timers state, shared with the screen. |
| `app/src/db/timers.ts`    | The queries. A change runs in one transaction that first locks the user's own row, which puts one person's presses in order; then it locks the items it changes, as Django does. |
| `app/web/lib/today.ts`    | Turns the timers state and a moment into today's rows, with their times, order and marks. It knows nothing of the screen. |
| `app/web/lib/day.ts`      | Turns the timers state and a moment into the day's span and its blocks, as moments, not pixels. It knows nothing of the screen either. |
| `app/web/`                | The screen, from five components: the menu, the clock, today, the day and the list. |

A timer is only a start time on the item, kept in the database. Nothing has to keep running for
it to count, which is why it survives a closed app or a restarted server.

Today's rows need nothing from the server that the clock and the list don't, apart from which
groups are open. The screen works them out, so they grow with the clock, every second, without
asking. How today looks, and the pictures it was chosen over, is in
[0014](../decisions/0014-today-is-rows-of-names-and-times.md) and
[0018](../decisions/0018-colour-means-group.md).

Which groups are open is kept on the group itself, as a column Django's migrations add, and for
the items in no group on the layout
([0015](../decisions/0015-an-open-group-is-remembered-on-the-group.md)). The database fills in
the column's default, so an older release can still add groups after an upgrade is undone.

The day comes with the timers state, not from a route of its own. A block, its row and the
clock then change at the same moment when a timer stops, and one query reads both an item's time
and its entries, so they always agree. A day has few entries: 14 at most in nine months of use.
Why it shows the hours it does is in
[0019](../decisions/0019-the-day-runs-from-a-chosen-hour-until-now.md). The hour is a column on
the profile, which Django's migrations add and the database fills in, so an older release can
still add users after an upgrade is undone.

### Growth

The screen grows around today's time, with goals as a list above it, and around the day, with
each block leading to its own correction and other days to look back at. The clock, today, the
day and the list are therefore components that know nothing of where they sit, and the day is
given its span and blocks. A colour the user picks for a group fits where its place gives it one
now. Nothing more is built for that now.

## Not yet designed

| Requirement | Signal that brings it back |
| ----------- | -------------------------- |
| TIM-9, and TIM-1 after the fact, in the new app | Correcting time in the old app becomes a nuisance |
| TIM-15, stronger: how much of the day went untracked, as a number | The user catches themselves adding up the empty stretches |
| TIM-9, stronger: correcting a block, or filling an empty stretch, from the day itself | Following a block to the old app's page becomes a nuisance |
| TIM-17, and daily goals in TIM-18 | The user misses knowing how much of the day's time is left |
| TIM-3, rotation goals in TIM-18, and goals in TIM-5 | The timers screen has proven itself in daily use |
| TIM-13, which needs the installed app | The timers screen is installed on a phone |
| TIM-4, TIM-8 | The time dashboard moves. A flow from groups to their parts is one candidate for it ([0014](../decisions/0014-today-is-rows-of-names-and-times.md)) |
| TIM-5 for filters, and finding an item by name | Scrolling the list becomes a nuisance |

## Verification

Tests not named `smoke` are in `app/test/timers.test.ts` and run against a disposable PostgreSQL
database that Django's migrations created. TIM-V8 needs no database and is in
`app/test/today.test.ts`; TIM-V13 needs none either and is in `app/test/day.test.ts`.

| ID     | Serves                | Method        | Check |
| ------ | --------------------- | ------------- | ----- |
| TIM-V1 | TIM-1, TIM-11         | test          | "starting an item ends the one before it (TIM-V1)": the entry ends exactly when the new timer starts; two timers left by the old app both end; stopping adds one entry and clears the start. |
| TIM-V2 | TIM-11, TIM-12        | test          | "repeated and simultaneous presses do no harm (TIM-V2)": starting the running item keeps its start; a second stop adds no entry; several items started at once leave one running and no overlapping entries. |
| TIM-V3 | TIM-2, TIM-6, TIM-7   | test          | "lists what can be started (TIM-V3)": every item that isn't running, finished ones included, and their order; groups from the default layout; today's time around a 03:00 cutoff in a time zone other than UTC. |
| TIM-V4 | ACC-1, ACC-3, TIM-12  | test          | "touches only the user's own items (TIM-V4)": another user's item is never listed, and starting or stopping it answers 404 and changes nothing. "refuses what is not a JSON request (TIM-V4)": nothing changes either. |
| TIM-V5 | TIM-1, TIM-10, SYS-11 | test          | smoke: "a timer started in one app stops in the other (TIM-V5)": started on the new app and stopped through Django, and the reverse; each gives one entry. |
| TIM-V6 | TIM-5, TIM-6, TIM-7, TIM-10, TIM-11, TIM-12, SYS-11 | demonstration | Once, on the dev stack, at desktop and phone width: start, switch and stop; the clock, the list and the tab's title follow. Start on one window and see it on another within 30 seconds. Start two timers in the old app; both show, and starting an item ends both. With a timer running, restart the container; the clock still counts from the original start. Stop the container and press Start; the item says the server couldn't be reached, and the screen recovers once it is back. Follow every link between the two apps. |
| TIM-V7 | TIM-1, TIM-10, TIM-12 | test          | "a change that fails loses nothing (TIM-V7)": when the entry can't be written, start and stop answer 500 with the contract's message, log one line with the cause, and leave the timer running from its original start. The same holds when the database connection is lost halfway, and the next press works. |
| TIM-V8 | TIM-14, TIM-16        | test          | "today's rows (TIM-V8)": the total and every group's time, four levels deep, in a group that holds both items and groups; no group, with and without other groups; what is being timed counts as it runs and marks itself and its groups; only what has time today or is being timed has a row; the order, again after a running item overtakes another; a closed group gives no rows, and an open one gives its own. |
| TIM-V9 | TIM-16, ACC-1, ACC-3  | test          | "a group stays as it was left (TIM-V9)": the groups of the default layout and their paths, all closed at first; a nested group and the items in no group, opened in one session, are open in another, and closed again; a repeat changes nothing; groups added without the new column, as an older release adds them, work the same. Another user's group and one of another layout answer 404, and what isn't a JSON request of the right shape is refused; neither changes anything. |
| TIM-V10 | TIM-14, TIM-16       | demonstration | Once, on the dev stack, at desktop and phone width, with the copy of real data: the total and the groups match the old dashboard's for today. Start an item in a nested group; its time, its groups' and the total grow together, and the mark follows. Open a group down to its items. The other window shows the same groups open within 30 seconds. Stop the container and press a group; it goes back and says so. On the phone, today's time stands above the list and the clock stays in view. A screen reader's tree names each row with its time and whether it is open. |
| TIM-V11 | TIM-6, TIM-7, TIM-14 | demonstration | Once, on the dev stack, at desktop and phone width, with the copy of real data: each outermost group has its own colour, the same in its row, its square, its segment, the clock and the list, and everything inside it shares it. Track something in another group; no colour changes. Hours and minutes line up down the rows, in groups and items alike, and every row has its dots, one whose name wraps included. |
| TIM-V12 | TIM-15               | test          | "what the day is made of (TIM-V12)": for two users who set different cutoffs and time zones, neither of them the default, today's entries are on the item they belong to, running or not, oldest first; one that began before the cutoff is whole, and yesterday's and a completion's are absent. `dayFrom` follows the chosen hour, falls on the next calendar day for an hour before that user's cutoff, and is 08:00 for a profile added without the new column, as an older release adds it. |
| TIM-V13 | TIM-15               | test          | "the day's blocks (TIM-V13)": the span starts at the chosen hour, at an earlier block, and at the first block while that hour lies ahead; it ends now, or an hour after its start when that is later; what is being timed has a block that grows; blocks are in order of their start, and one that overlaps an earlier one says so. |
| TIM-V14 | TIM-5, TIM-9, TIM-15, SYS-7, SYS-11 | demonstration | Once, on the dev stack, at 1024 and 1600 pixels and at phone width: the day's blocks match the old app's history for today, and an empty stretch shows where nothing was tracked. Start, switch and stop; the block, the row and the clock change together. Point at a thin block, press it, and follow its title to the old app. Look closer and back; early in the day the magnifier can't be pressed. Change the hour in the old app; the day follows. Clear it and save; the page says why it refused and nothing changed. On the phone, open and close the day, and scroll it while looking closer. Go through the day with the keyboard, and read its blocks in a screen reader's tree. |
