# 0013. The new app runs timers in Django's tables

- Status: accepted
- Date: 2026-12-17

## Context

Timers move to the new app first among the signed-in screens, while goals, corrections and the
dashboard stay in Django. Both apps must show and change the same timers, and no recorded time
may be lost (SYS-10, SYS-11). Only one thing is to be timed at once (TIM-11), but Django's
tables and screens allow several.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| The new app calls Django's timer endpoints | They act on one item each, so a switch takes two requests and can stop halfway. They also need Django's form token, which the new app's screens don't have. |
| The new app owns a timer table, with one row per user | The database itself would allow only one timer, but Django's screens would neither see nor stop it without a copy kept in step. |

## Decision

The new app reads and writes Django's own tables: the start time on the item, and the history
entry added when a timer ends. It writes them exactly as Django does. It keeps to one timer by
ending every other one when it starts an item.

## Consequences

- A timer started in either app shows, counts and stops in both.
- Django can still leave several timers running. The new app shows them all and ends them at
  the next start.
- The new app's tests need a real database with Django's schema.
- Once Django is gone, the new app can move timers to a table that allows only one.
