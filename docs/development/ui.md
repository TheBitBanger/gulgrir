# UI

How screens are built. The stack itself is chosen in
[0002](../system/decisions/0002-typescript-full-stack.md).

## New app

- **React components everywhere they make sense.** A screen is composed of components, and
  repeated markup becomes one. Interaction happens in the page, not through full reloads.
  More components means less code to write and maintain.
- **Files that hot-reload.** A file that exports a component exports only components;
  shared constants and helpers get their own file. Otherwise an edit reloads the whole page
  and loses its state. shadcn/ui's own files stay as they come.
- **Start from shadcn/ui.** Every UI element starts as a shadcn/ui component, added with
  its CLI. Use it as it comes; edit the copy only where the screen needs something it lacks.
  Write a component from scratch only when shadcn/ui has nothing close.
- **Tokyo Night, Night variant.** Every color comes from that palette, mapped once onto
  shadcn/ui's theme variables, so components never set their own colors. There is no
  light theme.
- **Tailwind for styling.** shadcn/ui components are written in Tailwind classes, so the
  new app styles with Tailwind too.

### Buttons

- **One look everywhere.** Every icon button is the `IconButton` component, so a change to it
  reaches the whole app. A screen chooses its icon, its words and its size, never its colors.
- **An icon first.** A button shows an icon when one explains its action at a glance. Icons
  come from Lucide, the set shadcn/ui uses.
- **gulgrir's voice otherwise.** gulgrir is an ancient creature that devours things. An action
  no icon explains gets a short, funny text in that voice.
- **A plain tip on both.** On mouseover, a tip says in plain words what the button does. A
  phone shows no tips, so there the icon or text has to be enough. A screen reader gets the
  same words, with what the button acts on.

### What each color and style is for

A screen should be readable at a glance: each kind of information looks the same everywhere,
and different from the others. Use the theme's names, never a color directly.

| Style | For |
| ----- | --- |
| `foreground`, semibold | What a thing is called, such as an item's title |
| `foreground` | An item among the groups of today's time |
| `foreground`, small | The detail that matters now, such as today's time |
| `muted-foreground`, small | Every other detail, such as when an item was last tracked, and the units of a time |
| `group-1` to `group-6` | A group, and nothing else: its name wherever it appears, semibold when it is an outermost one, its segment of a bar, and its blocks of the day *(planned)*. An outermost group and everything inside it share one ([0018](../system/decisions/0018-colour-means-group.md)) |
| `muted-foreground`, where a group's colour would be | What is in no group |
| `primary` | What can be pressed, and the page you are on |
| `running` | The clock of what is being timed, the strongest thing on the screen; nothing else |
| `foreground`, a small dot | The mark of what is being timed, wherever it isn't the clock |
| `destructive` | Errors, and actions that delete |
| `card` | A panel set apart from the page's main content |

A list has one line between rows, the row under the mouse lights up, and its lines and
background end together. Where a row is only a name and a number, dots lead from one to the other
instead of the lines, and only a row that can be pressed lights up. Content that stops growing on
a wide screen leaves its space to something else, never to an empty strip.

## Django screens

They stay as they are until each one moves to the new app. Tailwind compiles
`src/tracker/static/tracker/css/tailwind.css` into `app.css`:

```
npm run build:css
npm run watch:css
```

Templates and static assets live under `src/tracker/templates` and `src/tracker/static`.
