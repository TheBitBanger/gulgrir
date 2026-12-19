import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { duration } from "@/lib/time";
import { type GroupRow, type TodayRow, today } from "@/lib/today";
import { type GroupPress, type Shown, useNow } from "@/lib/use-timers";

interface Presses {
  presses: GroupPress[];
  onPress: (group: GroupRow["group"], open: boolean) => void;
}

const SHADES = ["bg-group/80", "bg-group/56", "bg-group/38", "bg-group/26", "bg-group/18"];
const shade = (place: number) => SHADES[place % SHADES.length];

const keyOf = (row: TodayRow) => ("item" in row ? `item ${row.item}` : `group ${row.group}`);

/** How a time is divided into its rows. */
function Bar({ rows, className }: { rows: TodayRow[]; className: string }) {
  if (rows.length < 2) return null;
  return (
    <div aria-hidden className={cn("flex gap-0.5", className)}>
      {rows.map((row, place) => (
        <span
          key={keyOf(row)}
          className={cn("min-w-0.5 basis-0 rounded-xs", shade(place))}
          style={{ flexGrow: row.seconds }}
        />
      ))}
    </div>
  );
}

function RowText({ row, place }: { row: TodayRow; place: number }) {
  return (
    <>
      <span aria-hidden className={cn("size-3 shrink-0 rounded-xs", shade(place))} />
      <span className="relative min-w-0 flex-1 wrap-anywhere">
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
      <span className="shrink-0 text-foreground tabular-nums">{duration(row.seconds)}</span>
    </>
  );
}

function Group({
  row,
  place,
  top,
  ...props
}: Presses & { row: GroupRow; place: number; top: boolean }) {
  return (
    <>
      <Button
        variant="ghost"
        aria-expanded={row.open}
        onClick={() => props.onPress(row.group, !row.open)}
        className={cn(
          "h-auto min-h-11 w-full gap-2 border-0 px-1.5 py-1 text-left text-base font-normal whitespace-normal aria-expanded:not-hover:bg-transparent sm:min-h-9",
          top && "font-semibold",
        )}
      >
        <RowText row={row} place={place} />
        <ChevronRightIcon
          aria-hidden
          className={cn("text-muted-foreground", row.open && "rotate-90")}
        />
      </Button>
      <FieldError className="px-1.5 pb-1">
        {props.presses.find(({ group }) => group === row.group)?.error}
      </FieldError>
      {row.open && (
        <div className="pl-5">
          <Bar rows={row.rows} className="mx-1.5 my-1 h-2.5" />
          <Rows rows={row.rows} {...props} />
        </div>
      )}
    </>
  );
}

function Rows({ rows, top = false, ...props }: Presses & { rows: TodayRow[]; top?: boolean }) {
  return (
    <ul className={cn(top && "-mx-1.5")}>
      {rows.map((row, place) => (
        <li key={keyOf(row)}>
          {"item" in row ? (
            <div className="flex min-h-9 items-center gap-2 py-1 pr-7.5 pl-1.5 text-muted-foreground">
              <RowText row={row} place={place} />
            </div>
          ) : (
            <Group row={row} place={place} top={top} {...props} />
          )}
        </li>
      ))}
    </ul>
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
        <p className="text-lg font-semibold tabular-nums">{duration(seconds)}</p>
      </div>
      <Bar rows={rows} className="mb-2 h-6" />
      <Rows rows={rows} top {...props} />
    </>
  );
}
