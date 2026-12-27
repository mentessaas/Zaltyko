"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";
import { plus, type Season, type SeasonRequest, type StageKind } from "@/modules/group-season/domain/season";
import { dayText, monthOf, STAGE_WORDS, weekWords } from "@/modules/group-season/domain/words";

const HEIGHT = ["h-[9px]", "h-[34px]", "h-[68px]", "h-[102px]"] as const;
const STAR = "M10 1l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L10 15.2l-5.6 3.1 1.2-6.3L1 7.6l6.3-.8z";

/** What comes one after the other with the same name, and how many weeks it has. */
function runs<T>(all: readonly T[]): Array<{ of: T; weeks: number }> {
  const out: Array<{ of: T; weeks: number }> = [];
  for (const of of all) {
    if (out.at(-1)?.of !== of) out.push({ of, weeks: 0 });
    out.at(-1)!.weeks += 1;
  }
  return out;
}

/** The year on the cloth of the group: a bar for each week, as high as it is hard. */
export function SeasonYear({
  request,
  season,
  week,
  today,
  onWeek,
}: {
  request: SeasonRequest;
  season: Season;
  week: number;
  today: string;
  onWeek: (week: number) => void;
}) {
  const bars = useRef<HTMLDivElement>(null);
  const now = season.weeks.findIndex(({ monday, sunday }) => today >= monday && today <= sunday);
  const go = (next: number) => {
    onWeek(next);
    requestAnimationFrame(() => bars.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus());
  };
  const stages = runs<StageKind>(season.weeks.map(({ stage }) => stage));
  /** A name that would be cut in half is not written: on a phone, of only the long ones. */
  const room = (text: string, weeks: number, width: number) => (weeks / season.weeks.length) * width >= text.length * 8 + 16;
  return (
    <div className="relative mt-7">
      <div
        ref={bars}
        role="group"
        aria-label="El año, semana a semana. Con las flechas pasas de una a otra."
        className="flex h-[138px] gap-0.5 sm:h-[160px]"
        onKeyDown={(event) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!by) return;
          event.preventDefault();
          go(Math.min(season.weeks.length - 1, Math.max(0, week + by)));
        }}
      >
        {season.weeks.map((one) => {
          const chosen = one.n === week;
          return (
            <button
              key={one.n}
              type="button"
              aria-pressed={chosen}
              aria-label={`Semana del ${dayText(one.monday)}: ${weekWords(one, request, season).title}`}
              tabIndex={chosen ? 0 : -1}
              onClick={() => onWeek(one.n)}
              className="relative flex min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-[5px]"
            >
              {one.n === now ? (
                <span aria-hidden="true" className="absolute top-0 whitespace-nowrap text-sm font-bold after:absolute after:left-1/2 after:top-[21px] after:h-6 after:border-l-2 after:border-current">
                  hoy
                </span>
              ) : null}
              {one.main || one.trial ? (
                <svg viewBox="0 0 20 20" aria-hidden="true" className={cn("shrink-0 fill-current", one.main ? "h-[15px] w-[15px]" : "h-[11px] w-[11px] opacity-80")}>
                  <path d={STAR} />
                </svg>
              ) : null}
              <span
                className={cn(
                  "block w-full rounded-t-[5px]",
                  HEIGHT[one.load],
                  one.load === 0 ? "border-b-2 border-dashed border-[var(--group-light)]" : one.main || chosen ? "bg-club-paper" : "bg-[var(--group-light)]",
                  now >= 0 && one.n < now && !chosen && "opacity-55",
                  chosen && "outline outline-2 outline-offset-2 outline-[#ffffff]"
                )}
              />
            </button>
          );
        })}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-0.5 text-sm font-semibold">
        {runs(season.weeks.map(({ monday }) => monthOf(plus(monday, 3)))).map(({ of, weeks }, index) => (
          <span key={index} style={{ flexGrow: weeks }} className="min-w-0 basis-0 overflow-hidden whitespace-nowrap">
            {weeks > 2 ? of.slice(0, 3) : ""}
          </span>
        ))}
      </div>
      {stages.length > 1 ? (
        <div aria-hidden="true" className="mt-1.5 flex gap-0.5 text-sm font-semibold">
          {stages.map(({ of, weeks }, index) => (
            <span
              key={index}
              style={{ flexGrow: weeks }}
              className={cn("h-[27px] min-w-0 basis-0 overflow-hidden whitespace-nowrap rounded-[7px] px-2 py-[3px]", of === "competir" ? "bg-club-paper !px-0" : "bg-[#0a062040]")}
            >
              {of !== "competir" && room(STAGE_WORDS[of], weeks, 700) ? (
                <span className={cn(!room(STAGE_WORDS[of], weeks, 296) && "max-sm:hidden")}>{STAGE_WORDS[of]}</span>
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
