import { cn } from "cn";
import type { ReactNode } from "react";
import { FieldError } from "@/components/ui/field";
import { groupColor } from "@/lib/group-color";
import type { Press } from "@/lib/use-timers";
import type { Group, TrackedItem } from "../../src/timers-state.ts";

interface Props {
  item: TrackedItem;
  /** Shown before the group. */
  detail: ReactNode;
  groups: Group[];
  pressed: Press | undefined;
  titleClassName?: string;
}

/** What an item is: its title, which opens its page, a detail, its group, and a failed press. */
export function ItemLabel({ item, detail, groups, pressed, titleClassName }: Props) {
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
            <span className={groupColor(groups, item.group[0])}>{item.group.join(" › ")}</span>
          </>
        )}
      </p>
      {pressed?.item === item.id && <FieldError>{pressed.error}</FieldError>}
    </div>
  );
}
