# 0014. Today is rows of names and times, with a bar only for what is open

- Status: accepted; the bars of open groups are superseded by [0018](0018-colour-means-group.md)
- Date: 2026-12-19

## Context

The timers screen gets today's time by group (TIM-14, TIM-16). It has to answer "have I done
enough of this?" at a glance, for any arrangement of groups, on a desktop and a phone.

Working sketches were tried with three arrangements: a few nested groups, six levels of nesting,
and many groups side by side. Watching how the old dashboard is really read settled it. The eye
looks for a name, goes down to the group it wants, and reads the time. It barely uses the bars
and ignores the percentages.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| A bar on every row, as in the old app | It was read as a share of the group, which it wasn't. Bars with text between them are hard to compare. |
| One bar for the level in view, pressed to go inside | It looks best with many groups, but with deep nesting everything takes a trip in and out. |
| Blocks inside blocks | Names are cut short, worst on a phone. |
| Groups flowing from left to right into their parts | It shows best how time is divided, but names have no predictable place, so finding one takes a search. It also needs width. |
| Percentages next to the times | They answer no question anyone has about today. |
| The same order every day | The groups have no order of their own yet, so it would be alphabetical. |

## Decision

Each group is a row with its name and its time, most time first, and opens in place. The day and
each open group get one bar, divided into the rows below it, which shows how that time was
spent. On a phone, all of it stands above the list. Nothing shows a percentage.

## Consequences

- With everything closed, today is a short list with one bar, whatever the arrangement.
- Two groups are compared by their times, or inside the bar of what holds them both, not by the
  length of their own bars.
- Goals fit above the rows as a list of their own, so a goal deep inside a closed group is
  still in view. Columns beside the times were tried, and left names no room on a phone.
- The flow from left to right remains a candidate for the time dashboard, where seeing how time
  is divided is the point. It is to be compared with others then.
