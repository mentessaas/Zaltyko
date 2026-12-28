"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { plus } from "@/modules/group-season/domain/dates";
import type { MacroSeason, SeasonWeek } from "@/modules/group-season/domain/macro/answers";
import { partsOf, type Content, type MicroType, type Period } from "@/modules/group-season/domain/macro/macro";
import { sportOf, type Sport } from "@/modules/group-season/domain/macro/programme";
import { contentText, MICRO_WORDS, PERIOD_WORDS } from "@/modules/group-season/domain/macro/words";
import { monthOf, spanText } from "@/modules/group-season/domain/words-of-days";

/** Something is trained or competed in that week. */
export const isLive = ({ dates, meets }: SeasonWeek) => dates.length > 0 || meets.length > 0;

export const MICRO_TONE: Record<MicroType, string> = {
  R: "bg-[--step-1]",
  O: "bg-[--step-2]",
  A: "bg-[--step-2] shadow-[inset_0_0_0_2px_var(--step-4)]",
  CH: "bg-[--step-3]",
  C: "bg-[--step-4] text-[--on-4]",
};
const PERIOD_TONE: Record<Period, string> = {
  general: "bg-[--step-1]",
  especial: "bg-[--step-3]",
  competitivo: "bg-[--step-4] text-[--on-4]",
  transitorio: "bg-club-fill",
};
const CONTENT_TONE: Record<Content, string> = {
  elementos: "bg-[--step-1]",
  enlaces: "bg-[--step-2]",
  medio: "bg-[--step-3]",
  completo: "bg-[--step-4] text-[--on-4]",
  activo: "bg-club-fill",
};
const CONTENT_SHORT: Record<Content, string> = { elementos: "El.", enlaces: "Enl.", medio: "½", completo: "1", activo: "Desc." };
const shortOf = (content: Content, rhythmic: boolean) => (rhythmic && content === "enlaces" ? "Pt." : CONTENT_SHORT[content]);

/** What comes one after the other and is the same, and how many weeks it has. */
function runs<T>(all: readonly T[]): Array<{ of: T; weeks: number }> {
  const out: Array<{ of: T; weeks: number }> = [];
  for (const of of all) {
    if (!out.length || out.at(-1)!.of !== of) out.push({ of, weeks: 0 });
    out.at(-1)!.weeks += 1;
  }
  return out;
}
/** A holiday inside a period belongs to it. */
function filled<T>(weeks: readonly SeasonWeek[], of: (week: SeasonWeek) => T | undefined): Array<T | undefined> {
  let last: T | undefined;
  return weeks.map((week) => (last = of(week) ?? last));
}

/** A competition, the main one or a control. Its name is always beside it or read aloud. */
export function Mark({ kind }: { kind: "principal" | "control" | "test" }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={cn("shrink-0", kind === "principal" ? "h-5 w-5" : "h-3.5 w-3.5")}>
      {kind === "principal" ? (
        <path className="fill-current" d="M10 1l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L10 15.2l-5.6 3.1 1.2-6.3L1 7.6l6.3-.8z" />
      ) : kind === "control" ? (
        <path className="fill-current" d="M10 0l10 10-10 10L0 10z" />
      ) : (
        <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="4" />
      )}
    </svg>
  );
}

/** Width of the names of the rows. */
const NAMES = 124;
const band = "overflow-hidden rounded-[7px] px-1 text-center text-[13px] font-semibold leading-[1.1]";

/** The whole macrocycle in one table, a column for each week, as it is drawn on paper. */
export function MacroChart({
  season,
  volumes,
  week,
  today,
  onWeek,
}: {
  season: MacroSeason;
  /** Elements of each week for one gymnast. */
  volumes: readonly number[];
  week: number;
  today: string;
  onWeek: (week: number, focus?: boolean) => void;
}) {
  const { weeks } = season;
  const box = useRef<HTMLDivElement>(null);
  // It does not fit in a phone: the week that is being looked at is always in sight.
  useEffect(() => {
    const cell = box.current?.querySelector<HTMLElement>(`[data-week="${week}"]`)?.closest("td");
    if (!box.current || !cell) return;
    const { scrollLeft, clientWidth } = box.current;
    if (cell.offsetLeft < scrollLeft + NAMES + 20 || cell.offsetLeft > scrollLeft + clientWidth - 40) box.current.scrollLeft = cell.offsetLeft - (NAMES + clientWidth) / 2;
  }, [week]);
  const top = Math.max(1, ...volumes);
  const now = weeks.findIndex(({ monday, sunday }) => today >= monday && today <= sunday);
  const go = (from: number, by: 1 | -1) => {
    let next = from + by;
    while (weeks[next] && !isLive(weeks[next]!)) next += by;
    if (weeks[next]) onWeek(next, true);
  };
  const row = (name: string, unit: string, cells: ReactNode, className?: string) => (
    <tr className={className}>
      <th scope="row" className="sticky left-0 z-10 bg-club-bg pr-2 text-left align-middle text-sm font-semibold leading-tight">
        {name}
        {unit ? <span className="block text-[13px] font-medium text-club-soft">{unit}</span> : null}
      </th>
      {cells}
    </tr>
  );
  const each = (draw: (one: SeasonWeek) => ReactNode, className?: string) =>
    weeks.map((one) => (
      <td key={one.n} onClick={isLive(one) ? () => onWeek(one.n) : undefined} className={cn("relative p-0 text-center", one.n === week && "bg-club-fill-2", className)}>
        {draw(one)}
      </td>
    ));

  const periods = runs(filled(weeks, ({ period }) => period));
  const mesos = runs(filled(weeks, ({ meso, plan }) => (meso === undefined ? undefined : `${meso} ${plan.mesos[meso]!.name}`)));
  const contents = runs(filled(weeks, ({ content }) => content));
  const parts = runs(
    filled(weeks, ({ period, plan }) => {
      if (!period) return undefined;
      const { F, T, A } = partsOf(plan, period);
      return `${F} ${T} ${A}`;
    })
  );
  const rhythmic = sportOf(season.plan.input.level) === "gr";
  const dances = parts.some(({ of }) => of && !of.endsWith(" 0"));

  return (
    <div ref={box} role="region" aria-label="Plan gráfico, semana a semana" tabIndex={0} className="relative overflow-x-auto overscroll-x-contain print:overflow-visible">
      <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-[3px]" style={{ minWidth: NAMES + weeks.length * 20 }}>
        <caption className="sr-only">Plan gráfico del macrociclo, semana a semana</caption>
        <colgroup>
          <col style={{ width: NAMES }} />
          <col span={weeks.length} />
        </colgroup>
        <tbody>
          {row(
            "Mes",
            "",
            runs(weeks.map(({ monday }) => monthOf(plus(monday, 3)))).map(({ of, weeks: many }, i) => (
              <td key={i} colSpan={many} className="overflow-hidden whitespace-nowrap border-b-2 border-club-line pb-0.5 text-sm font-semibold">
                {many > 3 ? of : of.slice(0, 3)}
              </td>
            ))
          )}
          {row("Período", "", periods.map(({ of, weeks: many }, i) => <td key={i} colSpan={many} className={cn(band, "h-9 [hyphens:auto]", of && PERIOD_TONE[of])}>{of ? PERIOD_WORDS[of] : null}</td>))}
          {row(
            "Mesociclo",
            "",
            mesos.map(({ of, weeks: many }, i) => (
              <td key={i} colSpan={many} className={cn(band, "h-11 bg-club-fill [hyphens:auto]")}>
                {of?.slice(of.indexOf(" ") + 1)}
              </td>
            ))
          )}
          {row(
            "Contenido",
            "",
            contents.map(({ of, weeks: many }, i) => (
              <td key={i} colSpan={many} title={of && contentText(of, rhythmic)} className={cn(band, "h-8 whitespace-nowrap", of && CONTENT_TONE[of])}>
                {of ? (many > 5 ? contentText(of, rhythmic) : many > 1 ? shortOf(of, rhythmic) : "") : null}
              </td>
            ))
          )}
          {row(
            "Competición",
            "y controles",
            each(({ meets, controls }) => {
              const said = [...meets.map(({ name }) => name), ...controls].join(", ");
              if (!said) return null;
              return (
                <span title={said} className="grid h-7 place-items-center">
                  <Mark kind={meets.some(({ kind }) => kind === "principal") ? "principal" : meets.length ? "control" : "test"} />
                  <span className="sr-only">{said}</span>
                </span>
              );
            })
          )}
          {row(
            "Microciclo",
            "",
            each((one) => (
              <button
                type="button"
                data-week={one.n}
                disabled={!isLive(one)}
                aria-pressed={one.n === week}
                aria-label={`Microciclo ${one.n + 1}. ${spanText(one.monday, one.sunday)}. ${one.micro ? MICRO_WORDS[one.micro] : one.off}${one.n === now ? ". Esta semana" : ""}`}
                tabIndex={one.n === week ? 0 : -1}
                onKeyDown={(event) => {
                  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key] as 1 | -1 | undefined;
                  if (!by) return;
                  event.preventDefault();
                  go(one.n, by);
                }}
                className={cn(
                  "relative block h-9 w-full rounded-[7px] text-[13px] font-bold aria-pressed:z-[1] aria-pressed:shadow-[0_0_0_2px_var(--club-bg),0_0_0_4px_var(--club-ink)]",
                  one.micro ? MICRO_TONE[one.micro] : "border border-dashed border-club-line"
                )}
              >
                {one.micro}
              </button>
            ))
          )}
          {row(
            "Volumen",
            "elementos",
            each(
              ({ n }) =>
                volumes[n] ? <span title={`${volumes[n]} elementos`} style={{ height: Math.max(3, Math.round((volumes[n]! / top) * 58)) }} className="mx-px block rounded-t bg-[--step-4]" /> : null,
              "h-16 align-bottom"
            )
          )}
          {row(
            "Intensidad",
            "de 40 a 80 %",
            each(
              ({ dates, intensity }) =>
                dates.length ? (
                  <span title={`${intensity} %`} style={{ bottom: Math.round((intensity - 38) * 0.95) }} className="absolute inset-x-0 h-1 rounded-sm bg-club-ink" />
                ) : null,
              "h-12 border-b border-club-line"
            )
          )}
          {row(
            "Tiempo",
            dances ? "% F, T y A" : "% F y T",
            parts.map(({ of, weeks: many }, i) => {
              if (!of) return <td key={i} colSpan={many} />;
              const [F, T, A] = of.split(" ").map(Number) as [number, number, number];
              const share = { F, T, A };
              return (
                <td key={i} colSpan={many} className="p-0">
                  <span className="flex h-7 gap-0.5">
                    {(["F", "T", "A"] as const).filter((part) => share[part]).map((part) => (
                      <span
                        key={part}
                        style={{ flexGrow: share[part] }}
                        title={`${{ F: "Física", T: "Técnica", A: "Artística" }[part]}, ${share[part]} %`}
                        className={cn("grid min-w-0 basis-0 place-items-center overflow-hidden rounded-[5px] text-[13px] font-semibold", { F: "bg-[--step-1]", T: "bg-[--step-3]", A: "bg-[--step-2]" }[part])}
                      >
                        {many * share[part] > 200 ? `${part} ${share[part]}` : many * share[part] > 70 ? part : ""}
                      </span>
                    ))}
                  </span>
                </td>
              );
            })
          )}
          {row(
            "Semana",
            "",
            each(({ n }) => <span className={cn("whitespace-nowrap text-[13px]", n === now ? "font-bold" : "text-club-soft")}>{n === now ? "hoy" : (n === 0 || (n + 1) % 4 === 0) && Math.abs(n - now) !== 1 ? n + 1 : ""}</span>)
          )}
        </tbody>
      </table>
    </div>
  );
}

const LEGEND: readonly MicroType[] = ["O", "CH", "A", "C", "R"];
export function MacroLegend({ sport }: { sport: Sport }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-club-soft print:mt-2 print:gap-x-3 print:gap-y-1 print:[zoom:0.7]">
      {LEGEND.map((kind) => (
        <li key={kind} className="flex items-center gap-2">
          <span className={cn("grid h-[26px] min-w-[26px] place-items-center rounded-[7px] px-1 text-[13px] font-bold text-club-ink", MICRO_TONE[kind])}>{kind}</span>
          {MICRO_WORDS[kind]}
        </li>
      ))}
      {([["principal", "Competición principal"], ["control", "Otra competición"], ["test", "Control en el gimnasio"]] as const).map(([kind, text]) => (
        <li key={kind} className="flex items-center gap-2">
          <Mark kind={kind} />
          {text}
        </li>
      ))}
      <li>{sport === "gr" ? "El., montaje y elementos. Pt., partes. " : ""}½, medio ejercicio. 1, ejercicio completo.</li>
      <li>F, física. T, técnica.{sport === "gam" ? "" : sport === "gr" ? " A, danza y expresión." : " A, artística."}</li>
    </ul>
  );
}
