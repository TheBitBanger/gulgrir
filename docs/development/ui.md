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

## Django screens

They stay as they are until each one moves to the new app. Tailwind compiles
`src/tracker/static/tracker/css/tailwind.css` into `app.css`:

```
npm run build:css
npm run watch:css
```

Templates and static assets live under `src/tracker/templates` and `src/tracker/static`.
