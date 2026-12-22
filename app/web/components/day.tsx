import { cn } from "cn";
import { ChevronRightIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import type { Block, Day as DaySoFar } from "@/lib/day";
import { groupColor } from "@/lib/group-color";
import { duration, timeOfDay } from "@/lib/time";
import type { Group } from "../../src/timers-state.ts";

const HOUR = 3_600_000;
const NAME = "How it went";

// Heights are in rem, so they follow the size of the text.
const HOUR_LOOKED_CLOSER_AT = 9;
const FITS_LINE = 1.0625;
const FITS_TWO_LINES = 2.375;
const THIN = 0.5625;
const THINNEST = 0.1875;
const HOUR_LABEL = 1.375;

const keyOf = ({ item, start, overlaps }: Block) => `${item} ${start} ${overlaps}`;

const lasted = ({ start, end }: Block) => duration((end - start) / 1000);

const timesOf = (block: Block) =>
  `${timeOfDay(block.start)} to ${block.running ? "now" : timeOfDay(block.end)}, ${lasted(block)}`;

/** The whole hours of this device's clock from `start` until `now`, `step` hours apart. */
function wholeHours(start: number, now: number, step: number): number[] {
  const hours = [];
  for (let hour = new Date(start - 1).setMinutes(60, 0, 0); hour <= now; hour += HOUR) {
    if (new Date(hour).getHours() % step === 0) hours.push(hour);
  }
  return hours;
}

/** What a block's height leaves room for. */
function BlockText({ block, height }: { block: Block; height: number }) {
  if (height < FITS_LINE) return null;
  const twoLines = height >= FITS_TWO_LINES;
  const detail = "truncate text-xs/4 font-normal text-muted-foreground tabular-nums";
  return (
    <>
      <span className="flex max-w-full items-center gap-2">
        <span className="truncate">{block.title}</span>
        {block.running && <span className="size-1.5 shrink-0 rounded-full bg-foreground" />}
        {!twoLines && <span className={cn(detail, "shrink-0")}>{lasted(block)}</span>}
      </span>
      {twoLines && <span className={cn(detail, "max-w-full")}>{timesOf(block)}</span>}
    </>
  );
}

/** The line above the day: a block's item and times, or when the first timer started. */
function Line({ block, first }: { block: Block | undefined; first: Block | undefined }) {
  return (
    <p className="flex min-w-0 flex-1 flex-wrap justify-end gap-x-2 text-right text-sm/4 text-muted-foreground tabular-nums">
      {block ? (
        <>
          <a
            href={`/my/items/${block.item}/`}
            className="min-w-0 truncate text-foreground hover:underline"
          >
            {block.title}
          </a>
          <span>{timesOf(block)}</span>
        </>
      ) : first ? (
        `First timer at ${timeOfDay(first.start)}`
      ) : (
        "No timer yet"
      )}
    </p>
  );
}

/** The day as it went, to scale. On a phone it starts as one line. */
export function Day({
  start,
  end,
  blocks,
  now,
  groups,
}: DaySoFar & { now: number; groups: Group[] }) {
  const [open, setOpen] = useState(false);
  const [closer, setCloser] = useState(false);
  const [pointed, setPointed] = useState<string>();
  const [kept, setKept] = useState<string>();
  const [height, setHeight] = useState(0); // It stays 0 while the day is closed.
  const measure = useCallback((plot: HTMLDivElement) => {
    const observer = new ResizeObserver(() =>
      setHeight(
        plot.clientHeight / Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
      ),
    );
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  const hours = (end - start) / HOUR;
  const wholeDay = Math.max(0, height - 1) / hours; // Without the space above and below it.
  const isLarge = wholeDay >= HOUR_LOOKED_CLOSER_AT;
  const perHour = closer ? Math.max(wholeDay, HOUR_LOOKED_CLOSER_AT) : wholeDay;
  const at = (time: number) => ((time - start) / HOUR) * perHour;
  const step = [1, 2, 3, 6, 12].find((apart) => apart * perHour >= HOUR_LABEL) ?? 24;
  const lines = wholeHours(start, now, step);
  const find = (key: string | undefined) => blocks.find((block) => keyOf(block) === key);

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-12 items-center gap-2">
        <h2 className="shrink-0">
          <span className="max-lg:hidden">{NAME}</span>
          <Button
            variant="ghost"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
              setCloser(false);
            }}
            className="-ml-2 h-11 px-2 text-base font-normal aria-expanded:not-hover:bg-transparent lg:hidden"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn("text-muted-foreground", open && "rotate-90")}
            />
            {NAME}
          </Button>
        </h2>
        <Line block={find(pointed) ?? find(kept)} first={blocks[0]} />
        <IconButton
          icon={closer ? ZoomOutIcon : ZoomInIcon}
          label={
            closer ? "See the whole day" : isLarge ? "Nothing to look closer at yet" : "Look closer"
          }
          target={NAME}
          busy={false}
          disabled={height === 0 || isLarge}
          onClick={() => setCloser(!closer)}
        />
      </div>
      {/* Reversed, so it starts at now and stays there as the day grows. */}
      <div
        ref={measure}
        className={cn(
          "-mr-1 flex h-105 flex-col-reverse pr-1 lg:h-auto lg:min-h-0 lg:flex-1",
          closer ? "overflow-y-auto" : "overflow-hidden",
          !open && "max-lg:hidden",
        )}
      >
        <div className="shrink-0 py-2">
          <div className="relative flex gap-4" style={{ height: `${hours * perHour}rem` }}>
            <div
              aria-hidden
              className="relative shrink-0 text-xs/none text-muted-foreground tabular-nums"
            >
              <span className="invisible">{timeOfDay(now)}</span>
              {lines
                .filter((hour) => at(now) - at(hour) >= 0.8)
                .map((hour) => (
                  <span
                    key={hour}
                    className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
                    style={{ top: `${at(hour)}rem` }}
                  >
                    {timeOfDay(hour)}
                  </span>
                ))}
              <span
                className="absolute right-0 -translate-y-1/2 whitespace-nowrap text-foreground"
                style={{ top: `${at(now)}rem` }}
              >
                {timeOfDay(now)}
              </span>
            </div>
            <div className="relative min-w-0 flex-1">
              {lines.map((hour) => (
                <div
                  key={hour}
                  className="absolute inset-x-0 h-px bg-border/45"
                  style={{ top: `${at(hour)}rem` }}
                />
              ))}
              <ul aria-label={NAME}>
                {blocks.map((block) => {
                  const key = keyOf(block);
                  const length = at(block.end) - at(block.start);
                  const drawn = Math.max(THINNEST, length - 0.0625);
                  return (
                    <li
                      key={key}
                      className={cn(
                        "absolute right-0 has-focus-visible:z-2",
                        length < THINNEST && "z-1", // Or the next block would cover it.
                        groupColor(groups, block.group[0]),
                      )}
                      style={{
                        top: `${at(block.start)}rem`,
                        left: `${block.overlaps * 0.75}rem`,
                        height: `${drawn}rem`,
                      }}
                    >
                      <Button
                        variant="link"
                        aria-label={`${block.title}, ${timesOf(block)}`}
                        aria-pressed={key === kept}
                        onClick={() => setKept(key === kept ? undefined : key)}
                        onPointerEnter={() => setPointed(key)}
                        onPointerLeave={() => setPointed(undefined)}
                        onFocus={() => setPointed(key)}
                        onBlur={() => setPointed(undefined)}
                        className={cn(
                          "flex size-full flex-col items-start gap-0 rounded-sm border-0 text-sm/4 text-inherit transition-none hover:no-underline hover:inset-ring hover:inset-ring-foreground aria-pressed:inset-ring aria-pressed:inset-ring-foreground",
                          drawn < THIN
                            ? "bg-current p-0"
                            : "border-l-4 border-current bg-[color-mix(in_srgb,currentColor_34%,var(--card))] px-2 py-0",
                        )}
                      >
                        <span className="contents text-foreground">
                          <BlockText block={block} height={drawn} />
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <div
                className="pointer-events-none absolute inset-x-0 h-px bg-foreground"
                style={{ top: `${at(now)}rem` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
