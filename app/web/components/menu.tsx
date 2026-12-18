const LINKS = [
  { name: "Timers", href: "/timers" },
  { name: "Items", href: "/my/items/" },
  { name: "Time", href: "/my/time/" },
];

export function Menu() {
  return (
    <nav aria-label="Main" className="flex h-full items-center gap-1 px-2">
      {LINKS.map(({ name, href }) => (
        <a
          key={href}
          href={href}
          aria-current={location.pathname === href ? "page" : undefined}
          className="flex h-11 items-center rounded-lg px-3 text-muted-foreground hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary"
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
