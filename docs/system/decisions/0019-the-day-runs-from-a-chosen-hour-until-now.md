# 0019. The day runs from a chosen hour until now, and shows only what was tracked

- Status: accepted
- Date: 2026-12-22

## Context

The timers screen gets the day as it went (TIM-15), so time that wasn't tracked can be noticed.
Each user sets the cutoff their day starts at. It decides what counts as today, and someone who
works past midnight sets it hours before they get up. In the 60 days before, 41% of the gaps
between timers were under five minutes. Working sketches were tried with days shaped like real
ones.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Gaps as things of their own, from some length up | Which breaks matter is for the user to judge. At true scale a short one all but disappears and a long one is obvious. |
| From the first timer until now | It hides a late start. |
| The whole 24 hours | Sleep takes a third of it and squeezes the rest. |
| A chosen start and end | The hours still to come are empty, and nothing can be done about them yet. |
| A strip from left to right | Names don't fit in it, and it looks like the bar of today's time. |
| Always at a larger size, scrolling | The day is no longer seen at a glance. It is a press away instead. |

## Decision

The day is a column of blocks, to scale, from an hour the user chooses until now. An earlier timer
stretches it. The hour is a column on Django's profile, set next to the day cutoff, for the same
reasons as in [0015](0015-an-open-group-is-remembered-on-the-group.md).

## Consequences

- A late start shows as empty space at the top.
- Blocks shrink as the day goes on, and a timer of a few minutes becomes a thin line. Pointing at
  it tells the rest.
- The user has two hours to set: when their day starts counting, and when it starts showing.
- The setting moves with the Time settings page, whenever that does.
