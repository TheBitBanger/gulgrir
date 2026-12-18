import { cn } from "cn";
import type { ReactNode } from "react";
import { FieldError } from "@/components/ui/field";
import type { Press } from "@/lib/use-timers";
import type { TrackedItem } from "../../src/timers-state.ts";

interface Props {
  item: TrackedItem;
  /** Shown before the group. */
  detail: ReactNode;
  pressed: Press | undefined;
  titleClassName?: string;
}

/** What an item is: its title, which opens its page, a detail, its group, and a failed press. */
export function ItemLabel({ item, detail, pressed, titleClassName }: Props) {
  return (
    <div className="min-w-0 flex-1">
      <a
        href={`/my/items/${item.id}/`}
        className={cn("leading-snug font-semibold wrap-anywhere hover:underline", titleClassName)}
      >
        {item.title}
      </a>
      <p className="text-sm text-muted-foreground">
        {detail}
        {item.group.length > 0 && (
          <>
            {" · "}
            <span className="text-group">{item.group.join(" › ")}</span>
          </>
        )}
      </p>
      {pressed?.item === item.id && <FieldError>{pressed.error}</FieldError>}
    </div>
  );
}
