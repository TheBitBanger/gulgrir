# 0018. Colour means group, and only the day has a bar

- Status: accepted
- Date: 2026-12-22

## Context

[0014](0014-today-is-rows-of-names-and-times.md) gave today's time a bar for the day and one for
each open group, in shades of one colour. In daily use the times sat too far from their names to
follow, "6 h" and "8 min" ended at the same edge so the unit had to be read every time, and
groups and items looked alike. The day as it went now stands beside it and shows the same groups.
Working sketches were tried with days shaped like real ones.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| A bar in every group's row | It says whether a group's time was one thing or several, and in the 90 days before, 57% of the outermost groups held one. Open groups stay open, so what is inside is usually in view already. |
| A bar only on open groups | It repeats the rows right below it. Under its row, it also separates the group from what is in it. |
| The time before the name | It reverses how the rows are read, and nested names move away from their times. |
| A line between rows | It keeps rows apart but doesn't lead from a name to its time. |
| Long names cut to one line | A phone has no way to show the rest. |
| Times as 5:44 | Next to a clock with seconds, 0:34 reads as 34 seconds. |
| One colour for every group | A block of the day couldn't be matched to its group. |

## Decision

Each outermost group has a colour of its own, which its groups, its blocks in the day and its name
in the list share. Items are white. Only the day's total has a bar. Times stand at the end of the
row, hours and minutes each in a column, with dots leading to them.

## Consequences

- One rule tells groups from items on the whole screen, with no other indicator.
- Colours repeat after six outermost groups, and removing a group moves the colours of the ones
  added after it. Letting the user pick them would solve both.
- Green and red stay out of it, because they mean what is running and what went wrong.
- What a closed group holds takes a press to see, or a look at the day.
