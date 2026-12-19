# 0015. An open group is remembered on the group, in Django's tables

- Status: accepted
- Date: 2026-12-19

## Context

A group left open on the timers screen stays open on every device (TIM-16), so the database has
to keep it. [0003](0003-strangler-migration-on-shared-database.md) prefers new tables over
changing Django's, but the new app has no tables yet, and so no migrations of its own.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Each device remembers its own | The user wants the same view wherever they look. |
| The new app's first table | One yes or no per group doesn't justify a second set of migrations at every start. Data that is the new app's own, such as daily goals, will. |
| A list of open groups in the user's profile | It keeps the ids of deleted groups, and two devices can overwrite each other's change. |

## Decision

A Django migration adds `open_in_today` to the group, and to the layout for the items in no
group. It is false until set, and the database itself fills that in.

## Consequences

- A deleted group takes its state with it, and each layout remembers its own.
- Going back to an older release needs no step: it ignores the columns, and can still add
  groups.
- Only the new app reads or sets them. Django's models carry them because its migrations own
  the tables.
