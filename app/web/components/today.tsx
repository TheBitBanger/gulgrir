import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { groupColor } from "@/lib/group-color";
import { hoursAndMinutes } from "@/lib/time";
import { type GroupRow, type TodayRow, today } from "@/lib/today";
import { type GroupPress, type Shown, useNow } from "@/lib/use-timers";
import type { Group } from "../../src/timers-state.ts";

interface Presses {
  presses: GroupPress[];
  onPress: (group: GroupRow["group"], open: boolean) => void;
}

const ROW = "gap-2.5 px-1.5 py-3 leading-[1.2] items-baseline-last lg:py-2.25";

const keyOf = (row: TodayRow) => ("item" in row ? `item ${row.item}` : `group ${row.group}`);

const outermostColor = (row: TodayRow, groups: Group[]) =>
  groupColor(groups, "item" in row || row.group === null ? undefined : row.name);

/** A time with its hours and its minutes each in a column, which line up from row to row. */
function Time({ seconds, className }: { seconds: number; className?: string }) {
  const [hours, minutes] = hoursAndMinutes(seconds).split(":");
  const unit = "text-xs font-normal text-muted-foreground";
  return (
    <span
      className={cn(
        "grid shrink-0 grid-cols-[minmax(2ch,auto)_minmax(0.75ch,auto)_2.4ch_auto] items-baseline justify-items-end gap-x-1 tabular-nums",
        className,
      )}
    >
      {hours !== "0" && (
        <>
          <span>{hours}</span> <span className={unit}>h</span>{" "}
        </>
      )}
      <span className="col-start-3">{hours === "0" ? Number(minutes) || "<1" : minutes}</span>{" "}
      <span className={unit}>min</span>
    </span>
  );
}

/** `color` is the group's own, or that of the group an item is in. */
function RowText({ row, color, top }: { row: TodayRow; color: string; top: boolean }) {
  return (
    <>
      {top && (
        <span
          aria-hidden
          className={cn("size-3 shrink-0 self-center rounded-xs bg-current/80", color)}
        />
      )}
      {/* Dots follow the name's last line to the end; the padding always leaves room for a few. */}
      <span
        className={cn(
          "relative -ml-1 min-w-0 flex-1 overflow-x-clip pr-7.5 pl-1 wrap-anywhere after:absolute after:ml-2 after:h-[0.95em] after:w-full after:border-b-2 after:border-dotted after:border-muted-foreground/45",
          "group" in row && [color, top && "font-semibold"],
        )}
      >
        {"item" in row ? (
          <a href={`/my/items/${row.item}/`} className="hover:underline">
            {row.name}
          </a>
        ) : (
          row.name
        )}
        {row.running && (
          <>
            <span className="sr-only">(being timed)</span>
            <span
              aria-hidden
              className="ml-2 inline-block size-1.5 rounded-full bg-foreground align-middle"
            />
          </>
        )}
      </span>{" "}
      <Time seconds={row.seconds} />
    </>
  );
}

function GroupInToday({
  row,
  color,
  top,
  ...props
}: Presses & { row: GroupRow; color: string; top: boolean }) {
  return (
    <>
      <Button
        variant="ghost"
        aria-expanded={row.open}
        onClick={() => props.onPress(row.group, !row.open)}
        className={cn(
          "h-auto w-full border-0 text-left text-base font-normal whitespace-normal aria-expanded:not-hover:bg-transparent",
          ROW,
        )}
      >
        <RowText row={row} color={color} top={top} />
        <ChevronRightIcon
          aria-hidden
          className={cn("self-end text-muted-foreground", row.open && "rotate-90")}
        />
      </Button>
      <FieldError className="px-1.5 pb-1">
        {props.presses.find(({ group }) => group === row.group)?.error}
      </FieldError>
      {row.open && (
        <ul className={top ? "pl-5.5" : "pl-3.5"}>
          {row.rows.map((inside) => (
            <Row key={keyOf(inside)} row={inside} color={color} {...props} />
          ))}
        </ul>
      )}
    </>
  );
}

function Row({
  row,
  color,
  top = false,
  ...props
}: Presses & { row: TodayRow; color: string; top?: boolean }) {
  return (
    <li>
      {"item" in row ? (
        <div className={cn("flex", ROW, "pr-8")}>
          <RowText row={row} color={color} top={top} />
        </div>
      ) : (
        <GroupInToday row={row} color={color} top={top} {...props} />
      )}
    </li>
  );
}

/** Today's time, in total and by group. */
export function Today({ state, clockOffset, ...props }: Shown & Presses) {
  const { seconds, rows } = today(state, useNow({ state, clockOffset }));
  if (rows.length === 0) return <p className="text-muted-foreground">Nothing tracked today</p>;
  return (
    <>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2>Today</h2>
        <Time seconds={seconds} className="text-lg font-semibold" />
      </div>
      <div aria-hidden className="mb-2 flex h-6 gap-0.5">
        {rows.map((row) => (
          <span
            key={keyOf(row)}
            className={cn(
              "min-w-0.5 basis-0 rounded-xs bg-current/80",
              outermostColor(row, state.groups),
            )}
            style={{ flexGrow: row.seconds }}
          />
        ))}
      </div>
      <ul className="-mx-1.5">
        {rows.map((row) => (
          <Row
            key={keyOf(row)}
            row={row}
            color={outermostColor(row, state.groups)}
            top
            {...props}
          />
        ))}
      </ul>
    </>
  );
}
