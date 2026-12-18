# Time tracking requirements

Time tracking is the second-largest part of gulgrir, after the library and metadata. It is
how the user rotates between items in practice: each block of the day (office work, personal
work, leisure) gets a goal, and once the goal is met, the next item takes its place.

| ID    | Need                                                                                                                              | Why                                                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| TIM-1 | A user needs to record time spent on an item, live or after the fact.                                                             | To see where their time actually goes.                                                 |
| TIM-2 | A user needs to arrange items into groups of their own, nested if needed, and see time add up across them.                         | Each person splits their life differently, for example work vs play, and wants to see the split. |
| TIM-3 | A user needs time goals per item or group that tell them when they've done enough, with a few open at once and each replaced when it's met. | It tells them when to rotate to the next item, and staying with a few avoids switching context every day. |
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
