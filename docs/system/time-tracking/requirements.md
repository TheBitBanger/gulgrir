# Time tracking requirements

Time tracking is the second-largest part of gulgrir, after the library and metadata. It is
how the user rotates between items in practice: each block of the day (office work, personal
work, leisure) gets a goal, and once the goal is met, the next item takes its place.

## Terms

| Term          | Means |
| ------------- | ----- |
| Group         | Items and other groups a user puts together, such as work or leisure. An item is in at most one group of a layout, so its time counts once; a saved filter only finds items and holds none. The old app calls a group a bucket. |
| Layout        | One way of arranging items into groups. A user can have several. |
| Today         | The user's own day, which starts at the hour they choose, not at midnight. |
| Daily goal    | The time a user would like to give a group or an item each day. It starts again every day. |
| Rotation goal | The time a user wants to give a group or an item before rotating to another, over as many days as it takes. The old app calls it a focus sprint. |
| Goal          | Either of the two. Both are suggestions: nothing is enforced, and the user can change or drop one at any time. |

## Requirements

| ID    | Need                                                                                                                              | Why                                                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| TIM-1 | A user needs to record time spent on an item, live or after the fact.                                                             | To see where their time actually goes.                                                 |
| TIM-2 | A user needs to arrange items into groups of their own, nested if needed, and see time add up across them.                         | Each person splits their life differently, for example work vs play, and wants to see the split. |
| TIM-3 | A user needs rotation goals that show them how far they've come, how much is left and when they've done enough, with a few open at once and each replaced when it's met. | It tells them when to rotate to the next item, and staying with a few avoids switching context every day. |
| TIM-4 | A user needs to move through their recorded time from any angle: over a period they choose, by a grouping they choose, from the whole down to one item and as much unfolded at once as they like, with averages. Items with no time can be included. | To see how their time is spread, whether they're consistent, and what they've neglected. |
| TIM-5 | A user needs one-step access, from anywhere in the product, to their goals, frequently used filters and the items they're working on, and to start or stop a timer. | So they don't have to remember what they're working on or navigate to find it.         |
| TIM-6 | A user needs to see what is being timed and for how long, at a glance, wherever they are in the product and on whichever device they pick up. | They check it constantly, and it tells them how long they've been at something. |
| TIM-7 | A user needs the items they're working on to be ready to start again, kept up to date by what they actually track rather than by hand. | Most days are spent on the same few items. Searching for each one is tiring, and so is maintaining a list of them. |
| TIM-8 | A user needs to compare the time spent across their groups, and then across the items inside one, over all time or a recent period, find the least-served, and start timing it from there. Items never tracked count too. | That is how they decide what to do next, for projects and for leisure alike. Which period is fair depends on what they're choosing. |
| TIM-9 | A user needs to correct recorded time with little effort, as they stop a timer or later: when it started or ended, which item it belongs to, or that it shouldn't exist. | Timers get forgotten or started on the wrong item, and wrong time misleads every comparison and goal. |
| TIM-10 | Time being recorded needs to survive closing the product, losing the connection, switching devices and restarting the server. | A timer runs while they're busy with something else, so nobody is watching to notice it was lost. |
| TIM-11 | A user needs one thing timed at a time: starting an item ends the one before it. | Working on two things at once is multitasking, which they're trying to avoid, and a forgotten timer counts the same hours twice. |
| TIM-12 | A user needs to see at once that starting or stopping took effect, and to be told when it didn't. | A press that silently fails loses the time, or leaves a timer running. |
| TIM-13 | A user needs to be told about a timer that has probably been forgotten, even with the product closed. It is never stopped for them. | Some have run overnight, but real sessions also last many hours, so only the user can tell which it is. |
| TIM-14 | A user needs to see, at a glance and next to their timers, how much time they've tracked today, in total and in each of their own groups, with how each compares to the ones beside it. Items in no group count towards the total too, so everything adds up. What is being timed counts as it runs. A phone tells them the same. | It tells them whether they've done enough of one thing to move on, how much is left for the rest of a group once part of it is spent, and whether they've done enough for the day, without leaving the timers to find out. |
| TIM-15 | A user needs to see today as it went, from the hour they mean to begin until now: what they tracked, when, and how long each took next to the rest, so the time they didn't track stands out by itself, a late start included. | Time they didn't track shows up nowhere else. It is either a part of the day they weren't aware of, or a timer they forgot to start. Only they can tell a break from a forgotten timer. |
| TIM-16 | A user needs that picture of today to fit however they've arranged their groups, few or many and nested to any depth: the groups they've used today in brief first, each opened as far down as they like, to its items, and kept the way they left it on every device. | Everyone splits their life differently, and what one person checks all day is clutter to another. |
| TIM-17 | A user needs daily goals that show them, next to today's time, how far they've come and how much is left. | They give the day a structure to lean on, and spare the user working out in their head what is left. |
| TIM-18 | A user needs to see both goals of a group or an item together with its time today, also on a day they haven't worked on it yet. | A goal says they mean to work on it, so one they haven't touched is worth seeing, and both goals answer the same question: keep going, or move on. |
