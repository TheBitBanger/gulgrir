import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  icon: LucideIcon;
  /** What it does, in plain words: its tip, and its name for a screen reader. */
  label: string;
  /** What it acts on, which a screen reader hears after the label. */
  target: string;
  /** Its action is under way. */
  busy: boolean;
  disabled: boolean;
  /** Fills the icon's shape. */
  solid?: boolean;
  onClick: () => void;
  /** For its size only; its look is the same everywhere. */
  className?: string;
}

/** The app's icon button; how it is used is in docs/development/ui.md. */
export function IconButton({ icon: Icon, label, target, busy, solid, className, ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            {...props}
            className={cn(
              "size-11 rounded-full border-primary/35 bg-primary/20 p-0 text-primary hover:bg-primary/35",
              !busy && "data-disabled:opacity-50",
              className,
            )}
            aria-label={`${label}: ${target}`}
            focusableWhenDisabled // Otherwise a press from the keyboard would lose its place.
          />
        }
      >
        {busy ? (
          <Spinner aria-hidden className="size-2/5" />
        ) : (
          <Icon aria-hidden className={cn("size-2/5", solid && "fill-current")} />
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
