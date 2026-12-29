"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { isOurs, type MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { choicesFor } from "@/modules/group-season/domain/macro/code";
import { bonusOf, dScore, phaseOf, type Macro, type Phase, type Track } from "@/modules/group-season/domain/macro/macro";
import { appsOf, FOR_ALL, SKILL, specOf, sportOf, type App, type Level, type Req } from "@/modules/group-season/domain/macro/programme";
import { writtenApps } from "@/modules/group-season/domain/macro/own";
import { FOR_ALL_MEN } from "@/modules/group-season/domain/macro/programme-men";
import { FOR_ALL_RHYTHMIC } from "@/modules/group-season/domain/macro/programme-rhythmic";
import { decimal, PHASE_WORDS } from "@/modules/group-season/domain/macro/words";
import { dayNumber, monthOf } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../../controls";
import { PlaceIcon } from "../PlaceIcon";
import { FigCodes, useSeasonLibrary } from "../SeasonLibrary";
import { useAppWord } from "../words-of-country";
import { PLACE } from "./SessionParts";

const PHASE_TONE: Record<Phase, string> = {
  aprendizaje: "bg-[--step-1] shadow-[inset_0_0_0_1.5px_var(--step-3)]",
  perfeccionamiento: "bg-[--step-2]",
  consolidacion: "bg-[repeating-linear-gradient(90deg,var(--step-2)_0_5px,transparent_5px_9px)]",
  enlace: "bg-[--step-3]",
  medio: "bg-[color-mix(in_srgb,var(--step-4)_70%,var(--club-bg))]",
  completo: "bg-[--step-4]",
};
const PHASE_LEGEND: ReadonlyArray<readonly [Phase, string]> = [
  ["aprendizaje", "Aprendizaje"],
  ["perfeccionamiento", "Perfeccionamiento"],
  ["consolidacion", "Consolidación"],
  ["enlace", "Enlaces"],
  ["medio", "½ ejercicios"],
  ["completo", "Ejercicios completos"],
];
const MARKS = [0, 1, 2, 3, 4] as const;
const short = (date: string) => `${dayNumber(date)} ${monthOf(date).slice(0, 3)}`;
const field = "min-h-11 min-w-0 rounded-[12px] bg-club-fill px-2 font-semibold disabled:opacity-100 print:min-h-0 print:appearance-none print:bg-transparent print:p-0";
/** Code, element, number, mark, weeks and date. On a phone, the weeks go under the rest. */
const ROW =
  "grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 lg:grid-cols-[74px_minmax(0,1.25fr)_104px_64px_minmax(0,1.5fr)_84px] print:grid-cols-[74px_minmax(0,1.25fr)_104px_64px_minmax(0,1.5fr)_84px]";

/** What the programme asks for, apparatus by apparatus: how each element is, and when it is worked on. */
export function MacroProgramme({
  season,
  now,
  onMark,
  onPick,
  onAsk,
  docsHref,
}: {
  season: MacroSeason;
  /** The week that the marks are of. */
  now: number;
  /** Missing for who cannot change it now. */
  onMark?: (track: Track, mark: number) => void;
  onPick?: (track: Track, fig: string) => void;
  /** She puts an element of the library in the season, or takes out one of hers. */
  onAsk?: (id: string, on: boolean, name: string) => void;
  docsHref?: string;
}) {
  const { plan, weeks, answers } = season;
  const { level, levels } = plan.input;
  const sport = sportOf(level);
  /** What each element is worked for, week by week, with the plan there was in each one. */
  const phasesOf = (id: string): Array<Phase | null> =>
    weeks.map(({ n, plan: then }) => {
      const track = n <= plan.main ? then.tracks.find((one) => one.id === id) : undefined;
      return track ? phaseOf(then, track, n) : null;
    });
  /** When it gets to 3 out of 4, from now on. */
  const arrival = (track: Track): { text: string; late?: boolean } => {
    if (track.state[now] === "listo") return { text: "listo" };
    const n = track.state.findIndex((state, i) => i > now && i <= plan.main && state === "listo");
    if (n > 0) return { text: short(weeks[n - 1]!.sunday) };
    if (track.late) return { text: "no llega", late: true };
    return { text: track.state.some((state, i) => i >= now && state !== "espera") ? "curso siguiente" : "sin hueco" };
  };
  const markedOn = (id: string) => {
    // What was marked of the element there was before is not of this one.
    const changed = [...answers.past].reverse().find(({ was }) => was.picks && was.picks[id] !== answers.picks[id])?.until ?? "";
    return [...answers.controls].reverse().find(({ on, marks }) => on >= changed && Object.hasOwn(marks, id))?.on;
  };

  const row = (track: Track, code: string, note = "") => {
    const { id, name, said, fig, value } = track;
    if (SKILL[id]!.open) {
      return (
        <li key={`${code} ${id}`} className={cn(ROW, "border-t border-club-line py-2.5 print:break-inside-avoid print:py-1.5")}>
          <b className="font-club-display text-[17px]">{code}</b>
          <p className="col-span-2 leading-snug lg:col-span-5 print:col-span-5">
            <b className="font-semibold">{name}</b>
            <span className="block text-sm text-club-soft">{[note, "Se planifican cuando compongas el ejercicio"].filter(Boolean).join(". ")}</span>
          </p>
        </li>
      );
    }
    const next = track.kind === "next";
    const choices = next ? [] : choicesFor(id, level);
    const { text, late } = arrival(track);
    const mark = Math.floor(track.mark[now]! + 0.001);
    const on = markedOn(id);
    return (
      <li key={`${code} ${id}`} className={cn(ROW, "border-t border-club-line py-2.5 print:break-inside-avoid print:py-1.5")}>
        <b className="font-club-display text-[17px]">{code}</b>
        <div className="min-w-0 leading-snug">
          <b className={cn("font-semibold", late && "text-club-due")}>{next ? said : name}</b>
          {note ? <span className="block text-sm text-club-soft">{note}</span> : null}
          {onAsk && answers.asks.includes(id) ? (
            <button
              type="button"
              aria-label={`Quitar ${said} de la temporada`}
              onClick={() => onAsk(id, false, said)}
              className="-mb-2 flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 print:hidden"
            >
              Quitar
            </button>
          ) : null}
          {choices.length ? (
            <select
              aria-label={`Elemento para ${name}`}
              data-mark={`${id} pick`}
              value={fig}
              disabled={!onPick}
              onChange={(event) => onPick?.(track, event.target.value)}
              className={cn(field, "mt-1.5 w-full")}
            >
              {choices.map((one) => (
                <option key={one.fig} value={one.fig}>
                  {one.fig} {one.name}, {one.value}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <p className="col-start-2 row-start-2 text-[15px] tabular-nums text-club-soft empty:hidden lg:col-start-3 lg:row-start-1 lg:text-club-ink print:col-start-3 print:row-start-1">
          {fig ? (
            <>
              <FigCodes sport={sport} app={track.app} fig={fig} />{" "}
            </>
          ) : null}
          {value ? <b className="font-semibold">{value}</b> : null}
        </p>
        <div className="col-start-3 row-start-1 lg:col-start-4 print:col-start-4">
          <select
            aria-label={`Dominio de ${said}, de 0 a 4`}
            data-mark={`${id} mark`}
            value={mark}
            disabled={!onMark}
            onChange={(event) => onMark?.(track, Number(event.target.value))}
            className={cn(field, "w-14 text-center")}
          >
            {MARKS.map((one) => (
              <option key={one}>{one}</option>
            ))}
          </select>
        </div>
        <Weeks phases={phasesOf(id)} main={plan.main} now={now} said={said} />
        <p className={cn("col-start-3 row-start-2 text-right text-[15px] leading-tight lg:col-start-6 lg:row-start-1 lg:text-left print:col-start-6 print:row-start-1 print:text-left", late ? "font-semibold text-club-due" : "font-semibold")}>
          {text}
          {on ? <span className="block text-[13px] font-medium text-club-soft">marcado {short(on)}</span> : null}
        </p>
      </li>
    );
  };

  const common = level.own ? null : commonOf(level);
  return (
    <section className="mt-9 print:mt-0 print:break-before-page print:[zoom:0.74]">
      <h2 className="text-[26px] font-bold lg:text-[32px]">{level.own ? "Lo que pide su nivel" : sport === "gr" ? "Lo que pide su categoría" : "Requisitos del programa, por aparato"}</h2>
      {level.own ? (
        <p className="mt-2 max-w-[76ch] font-semibold print:hidden">
          {isOurs(sport, answers.own!, answers.asks) ? "Esta lista es de Zaltyko, para que no empieces de cero. " : "Esta lista es la de vuestro club. "}
          Con tu reglamento delante, quita lo que no pida y añade lo que falte. La hacéis una vez: sirve para los demás grupos del mismo nivel.
        </p>
      ) : null}
      <p className="mt-2 max-w-[76ch] print:hidden">
        El dominio va de 0 a 4, en la escala de la FIG: con 3, el elemento está listo para competir en el país; con 4, a nivel internacional. Es
        el que prevé el plan hasta que lo marcas tú. Cámbialo cuando lo veas y el plan se rehace desde esta semana.
      </p>
      {docsHref ? (
        <p className="mt-1 print:hidden">
          <Link href={docsHref} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Documentos oficiales de tu federación
          </Link>
        </p>
      ) : null}
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-club-soft">
        {PHASE_LEGEND.map(([phase, text]) => (
          <li key={phase} className="flex items-center gap-2">
            <span className={cn("h-3.5 w-6 rounded", PHASE_TONE[phase])} />
            {text}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
        {appsOf(level).map((app) => (
          <Sheet key={app} plan={plan} app={app} up={levels[plan.rank + 1]?.id ?? ""} span={`De ${monthOf(weeks[0]!.sunday)} a ${monthOf(weeks[plan.main]!.sunday)}`} row={row} onAsk={onAsk} />
        ))}
      </div>
      {common ? (
        <div className="mt-3 rounded-[22px] bg-club-fill p-4 sm:p-5 print:break-inside-avoid">
          <h3 className="text-xl font-bold">{common.title}</h3>
          <ul className="mt-2 grid gap-1.5">
            {common.rules.map((one) => (
              <li key={one}>{one}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** What is asked of every level alike. */
function commonOf(level: Level): { title: string; rules: readonly string[] } {
  if (sportOf(level) === "gam") return { title: "En los cinco niveles Base", rules: FOR_ALL_MEN };
  if (level.by === "fmg") return { title: level.group ? "En todos los conjuntos" : "En todas las clases", rules: FOR_ALL_RHYTHMIC.MX[level.group ? "conjunto" : "individual"] };
  if (sportOf(level) === "gr") return { title: level.group ? "En todos los conjuntos Base" : "En todas las categorías Base", rules: FOR_ALL_RHYTHMIC.ES[level.group ? "conjunto" : "individual"] };
  return { title: "En los diez niveles Base", rules: FOR_ALL };
}

function Sheet({
  plan,
  app,
  up,
  span,
  row,
  onAsk,
}: {
  plan: Macro;
  app: App;
  up: string;
  span: string;
  row: (track: Track, code: string, note?: string) => ReactNode;
  onAsk?: (id: string, on: boolean, name: string) => void;
}) {
  const library = useSeasonLibrary();
  const appWord = useAppWord();
  const { level } = plan.input;
  const spec = specOf(level, app);
  const rhythmic = sportOf(level) === "gr";
  const mine = plan.tracks.filter((track) => track.app === app);
  const by = new Map(plan.tracks.map((track) => [track.id, track]));
  const { points, rc, of, bonus } = dScore(plan, app);
  const about = [
    ...spec.gear,
    ...(spec.vd && !rhythmic ? [`Valor máximo ${spec.vd}`] : []),
    ...((app === "BB" || app === "FX") && level.time ? [`Máximo ${level.time}`] : []),
    ...(spec.order ? ["En este orden"] : []),
    ...(spec.d ? [spec.d] : []),
    ...(spec.notes ?? []),
    ...spec.bonus.map(({ text }) => text),
  ];
  const steps = mine.filter(({ kind, id }) => kind === "step" || (kind === "option" && !plan.shown.has(id)));
  const bonuses = mine.filter(({ kind }) => kind === "bonus");
  const added = mine.filter(({ kind }) => kind === "extra");
  const next = mine.filter(({ kind, state }) => kind === "next" && state.some((one) => one !== "espera"));
  const noteOf = ({ choice, limit }: Req) => [choice, limit].filter(Boolean).join(". ");
  const group = (title: string, rows: ReactNode[]) =>
    rows.length ? (
      <>
        <h4 className="mt-4 text-base font-semibold text-club-soft print:break-after-avoid">{title}</h4>
        <ul className="mt-1.5">{rows}</ul>
      </>
    ) : null;
  return (
    <article className="rounded-[22px] border-[1.5px] border-club-line p-4 sm:p-5 print:border-0 print:p-0">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 print:break-after-avoid">
        <h3 className="flex items-center gap-2.5 text-2xl font-bold">
          <PlaceIcon place={PLACE[app]} />
          {app === "AP" && level.handles ? `Aparato: ${level.handles.join(" y ").toLowerCase()}` : appWord(app)}
        </h3>
        <p>
          {points === null ? "Requisitos a tiempo" : rhythmic ? "Suman" : "Nota D que se prepara"}{" "}
          <b className="font-club-display text-2xl font-bold tabular-nums">{points === null ? `${rc} de ${of}` : decimal(points)}</b>
          {bonus ? ` y ${decimal(bonus)} de bonificación` : ""}
        </p>
      </header>
      <ul className="mt-2.5 flex flex-wrap gap-1.5 text-[15px] leading-snug empty:hidden print:break-after-avoid">
        {about.map((one) => (
          <li key={one} className="rounded-[10px] bg-club-fill px-2.5 py-1 print:border print:border-club-line print:text-xs">
            {one}
          </li>
        ))}
      </ul>
      {spec.guide ? <p className="mt-2.5 max-w-[76ch] text-[15px] leading-snug text-club-soft print:text-xs">{spec.guide}</p> : null}
      <div aria-hidden="true" className={cn(ROW, "mt-4 hidden text-sm font-semibold text-club-soft lg:grid print:grid print:break-after-avoid")}>
        <span>{rhythmic ? "Pide" : level.own ? "Nº" : sportOf(level) === "gam" ? "Sección" : "RC"}</span>
        <span>Elemento</span>
        <span>Código FIG</span>
        <span>Dominio</span>
        <span>{span}</span>
        <span>A 3 sobre 4</span>
      </div>
      {group("Pasos previos que faltan", steps.map((track) => row(track, "Previo")))}
      {group("Requisitos del nivel", spec.reqs.flatMap((req) => req.skills.map((id, i) => row(by.get(id)!, req.code, i ? "" : noteOf(req)))))}
      {group("Para completar el valor del ejercicio", (spec.comp ?? []).map((id) => row(by.get(id)!, rhythmic ? "R" : "Salida", by.get(id)!.state[plan.main] === "listo" ? "" : rhythmic ? "Si no llega, se compite sin él" : "Mientras no llegue, se compite con la que ya hacen")))}
      {group("Para la bonificación", bonuses.map((track) => row(track, plan.bonuses.has(track.id) ? `+${decimal(bonusOf(level, spec.bonus.find(({ id }) => id === track.id)?.plus))}` : "Previo")))}
      {group("Lo que añades tú", added.map((track) => row(track, "Tuyo")))}
      {group("Con el tiempo que queda, hacia el nivel siguiente", next.map((track) => row(track, up)))}
      {library && onAsk && writtenApps(sportOf(level)).includes(app) ? (
        <ClubButton
          tone="soft"
          className="mt-4 print:hidden"
          onClick={() => library.choose({ sport: sportOf(level), app }, mine.flatMap(({ fig }) => fig?.split(/ [+/] /) ?? []), (id, name) => onAsk(id, true, name))}
        >
          Añadir de la biblioteca <span className="sr-only">en {appWord(app).toLowerCase()}</span>
        </ClubButton>
      ) : null}
    </article>
  );
}

/** The weeks of one element, up to the competition. */
function Weeks({ phases, main, now, said }: { phases: ReadonlyArray<Phase | null>; main: number; now: number; said: string }) {
  const total = main + 1;
  const pieces: Array<{ phase: Phase; from: number; to: number }> = [];
  phases.slice(0, total).forEach((phase, n) => {
    const last = pieces.at(-1);
    // A week without class inside a stretch does not cut it.
    if (phase && last?.phase === phase && n - last.to <= 3 && phases.slice(last.to + 1, n).every((one) => !one)) last.to = n;
    else if (phase) pieces.push({ phase, from: n, to: n });
  });
  const words = pieces.length ? pieces.map(({ phase, from, to }) => `${PHASE_WORDS[phase].toLowerCase()}, semanas ${from + 1} a ${to + 1}`).join("; ") : "sin trabajo previsto";
  return (
    <div
      role="img"
      aria-label={`${said}: ${words}`}
      className="relative col-span-3 h-5 overflow-hidden rounded-md bg-club-fill lg:col-span-1 lg:col-start-5 lg:row-start-1 print:col-span-1 print:col-start-5 print:row-start-1"
    >
      {pieces.map(({ phase, from, to }) => (
        <span key={from} style={{ left: `${(100 * from) / total}%`, width: `${(100 * (to - from + 1)) / total}%` }} className={cn("absolute inset-y-0", PHASE_TONE[phase])} />
      ))}
      {now > 0 && now < total ? <span style={{ left: `${(100 * now) / total}%` }} className="absolute inset-y-0 w-0.5 bg-club-ink" /> : null}
    </div>
  );
}
