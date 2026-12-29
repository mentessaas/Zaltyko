"use client";

import { useId, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import { CLASS_GIRLS, goalsFor } from "@/modules/class-builder/domain/build-class";
import {
  answersOf,
  competes,
  minutesFor,
  PLAY_LEVELS,
  savedFrom,
  SEASON_WISH_MOST,
  seasonAnswersSchema,
  usualHolidays,
  type SeasonAnswers,
  type SeasonDraft,
} from "@/modules/group-season/domain/answers";
import { isDay, mondayOf, plus } from "@/modules/group-season/domain/dates";
import {
  ALONE_LEVELS,
  BASE_LEVELS,
  buildMacroSeason,
  DAYS_AFTER,
  EXERCISES_MOST,
  GROUP_LEVELS,
  isBase,
  isOwn,
  MEETS_MOST,
  MEN_LEVELS,
  MEXICO_ALONE,
  MEXICO_GROUP,
  rhythmicOf,
  sameList,
  sportOfWho,
  usualExercises,
  type MacroLevel,
} from "@/modules/group-season/domain/macro/answers";
import { whyNoProgramme } from "@/modules/group-season/domain/macro/countries";
import { EXPERIENCE, isNamed, MEXICO_WHEN, programmesOf } from "@/modules/group-season/domain/macro/country-levels";
import { OWN_NAME_MOST, startingAsks, writtenFor, type OwnLevel, type WrittenList } from "@/modules/group-season/domain/macro/own";
import type { Sport } from "@/modules/group-season/domain/macro/programme";
import { RHYTHMIC_APPARATUS, RHYTHMIC_WORDS, type Rhythmic, type RhythmicApparatus } from "@/modules/group-season/domain/macro/programme-rhythmic";
import { macroHeadline } from "@/modules/group-season/domain/macro/words";
import { buildSeason, LEVEL, stepsOf, withSteps, type Who } from "@/modules/group-season/domain/season";
import { OFF_NAME_MOST, SEASON_AGES, SEASON_DAYS_MOST, SEASON_OFF_MOST } from "@/modules/group-season/domain/shared";
import { headline, nameOf, upper, WEEKDAYS, WHO_WORDS } from "@/modules/group-season/domain/words";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { Step } from "../plan/pieces";

const HINTS: Record<Who, string> = {
  peques: "5 y 6 años, a jugar",
  iniciacion: "7 y 8 años, sin competir",
};
/** The levels of each sport whose programme is in Zaltyko, as they are chosen. By their number when they have one. */
const LEVELS: ReadonlyArray<{ of: Rhythmic; sport: Sport; title: string; short: boolean; all: readonly MacroLevel[] }> = [
  { of: "ES", sport: "gaf", title: "Compiten en femenina, nivel Base de la RFEG", short: true, all: BASE_LEVELS },
  { of: "ES", sport: "gam", title: "Compiten en masculina, nivel Base de la RFEG", short: true, all: MEN_LEVELS },
  { of: "ES", sport: "gr", title: "Compiten en individual, nivel Base de la RFEG", short: false, all: ALONE_LEVELS },
  { of: "ES", sport: "gr", title: "Compiten en conjunto, nivel Base de la RFEG", short: false, all: GROUP_LEVELS },
  { of: "MX", sport: "gr", title: "Compiten en individual, por clases de la Federación Mexicana", short: false, all: MEXICO_ALONE },
  { of: "MX", sport: "gr", title: "Compiten en conjunto, de la Federación Mexicana", short: false, all: MEXICO_GROUP },
];
/** RFEG calendar for 2027, still provisional, read on 28 December 2026. */
const WHEN: Record<Sport | "conjunto", string> = {
  gaf: "El Nacional Base femenino de 2027 es del 21 al 27 de junio.",
  gam: "El Nacional Base masculino de 2027 es del 15 al 19 de julio.",
  gr: "En 2027, el Nacional Base individual es del 13 al 18 de abril, y la Copa Base individual, del 8 al 12 de diciembre. Haz un plan para cada una.",
  conjunto: "En 2027, la Copa Base de conjuntos es del 29 de abril al 2 de mayo, y el Nacional Base de conjuntos, del 18 al 21 de noviembre. Haz un plan para cada una.",
};
const toggled = <T,>(all: readonly T[], one: T) => (all.includes(one) ? all.filter((other) => other !== one) : [...all, one]);

/** What she says of the group. The answer to «¿llegamos?» is there while she writes, before anything is saved. */
export function SeasonForm({
  name,
  look,
  answers,
  kept,
  country,
  sports,
  written: lists = [],
  today,
  fresh,
  onSave,
  onRemove,
  onClose,
}: {
  name: string;
  look: LeotardLook;
  /** What the form opens with: of a season already going, as it is today. */
  answers: SeasonDraft;
  /** The season that is being changed, to see what the change does to it. */
  kept: SeasonAnswers | null;
  country: string | null;
  sports: readonly Sport[];
  /** The levels that other groups of the club have already made theirs. */
  written?: readonly WrittenList[];
  today: string;
  /** There is no season yet: what comes out is only what a group like this usually brings. */
  fresh: boolean;
  /** Fails with the sentence to show. */
  onSave: (answers: SeasonAnswers) => Promise<void>;
  onRemove?: () => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(answers);
  const [usual, setUsual] = useState(fresh && answers.known.length > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const change = (next: Partial<SeasonDraft>) => {
    setError("");
    setDraft((now) => ({ ...now, ...next }));
  };
  const amount = (key: "minutes" | "girls" | "youngest"): Dispatch<SetStateAction<number>> => (next) => {
    setError("");
    setDraft((now) => ({ ...now, [key]: typeof next === "function" ? next(now[key]) : next }));
  };
  const read = useMemo(() => seasonAnswersSchema.safeParse(answersOf(draft)), [draft]);
  const next = useMemo(() => (read.success ? savedFrom(read.data, kept, today) : null), [read, kept, today]);
  const said = useMemo(() => (next ? (competes(next) ? macroHeadline(buildMacroSeason(next), today) : headline(next, buildSeason(next))) : ""), [next, today]);
  const known = withSteps(draft.known);
  const base = isBase(draft.who);
  const sport = isBase(draft.who) ? sportOfWho(draft.who) : "gaf";
  const without = whyNoProgramme(country, [sport]);
  /** What goes before the national one, as it is called there. */
  const local = { ES: "Autonómico", MX: "Estatal", US: "Estatal" }[country?.toUpperCase() ?? "ES"] ?? "Competición";
  const ready = LEVELS.filter((one) => sports.includes(one.sport) && one.of === (country?.toUpperCase() ?? "ES"));
  /** Alone or in a group of five, which category, and with what they compete. */
  const rhythmic = rhythmicOf(draft.who);
  const five = isOwn(draft.who) ? Boolean(draft.own?.five) : rhythmic?.kind === "conjunto";
  const written = isOwn(draft.who);
  const programmes = programmesOf(country, sports);
  /** With its own name and not one of the list: she is writing it. */
  const other = written && !isNamed(draft.own, sport, programmes);
  const category = rhythmic?.category;
  const prepared: readonly RhythmicApparatus[] = draft.exercises.length ? draft.exercises : isBase(draft.who) ? usualExercises(draft.who) : [];
  const going = isDay(draft.from) && mondayOf(today) > mondayOf(draft.from);
  const choose = (who: SeasonDraft["who"]) => {
    const { min, max } = minutesFor(who);
    // Each category has its own apparatus this year: hers do not go with it.
    change({ who, minutes: Math.min(max, Math.max(min, draft.minutes)), wish: who === "iniciacion" ? draft.wish : [], exercises: [], own: null, asks: [] });
  };
  const given = (of: Sport, own: OwnLevel) => writtenFor(of, own, lists)?.asks ?? startingAsks(of, own.stage, own.five);
  /** The one that this group had for that same level: going to another level and back does not lose it. */
  const had = (of: Sport, own: OwnLevel) =>
    answers.who === `own-${of}` && answers.own?.name === own.name && answers.own.stage === own.stage && answers.own.five === own.five ? answers.asks : null;
  /** The list is still the one that we put, or the one of another group of the club. */
  const untouched = !draft.own || sameList(draft.asks, given(sport, draft.own));
  const from = draft.own && untouched ? writtenFor(sport, draft.own, lists) : undefined;
  /** Each level has its own list. With another point of the scale and the same name it is still hers, when she had changed it. */
  const write = (of: Sport, own: OwnLevel) => {
    const who = `own-${of}` as const;
    const { min, max } = minutesFor(who);
    const goesOn = draft.who === who && !untouched && draft.own?.name === own.name && draft.own.five === own.five;
    change({
      who,
      own,
      asks: goesOn ? draft.asks : [...(had(of, own) ?? given(of, own))],
      minutes: Math.min(max, Math.max(min, draft.minutes)),
      wish: [],
      exercises: draft.who === who ? draft.exercises : [],
    });
  };
  /** A season that starts before, or ends after, brings the holidays there are in between: the ones that she took out stay out. */
  const move = (dates: Partial<Pick<SeasonDraft, "from" | "to">>) => {
    const { from, to } = { from: draft.from, to: draft.to, ...dates };
    const whole = [from, to, draft.from, draft.to].every((date) => isDay(date) && date.startsWith("20")) && from < to && to <= plus(from, SEASON_DAYS_MOST);
    const more = whole ? usualHolidays(from, to, country).filter((one) => one.to < draft.from || one.from > draft.to) : [];
    const off = [...draft.off, ...more.filter((one) => !draft.off.some((other) => other.from <= one.to && other.to >= one.from))];
    change({ ...dates, ...(more.length ? { off: off.sort((one, other) => (one.from < other.from ? -1 : 1)).slice(0, SEASON_OFF_MOST) } : {}) });
  };
  const compete = (main: string) => {
    const after = isDay(main) && main.startsWith("20") ? plus(main, DAYS_AFTER) : "";
    // Another day by hand: it is no longer the event between clubs that it was.
    change({ main: main || null, mainEvent: undefined, ...(base && after > draft.to ? { to: after } : {}) });
  };

  const fail = (text: string) => {
    setError(text);
    setBusy(false);
    requestAnimationFrame(() => alert.current?.focus());
  };
  const save = async () => {
    if (busy) return;
    if (base && !draft.main) return fail("Di qué día compiten: el plan se cuenta hacia atrás desde ahí.");
    if (!read.success) {
      const { issues } = read.error;
      // A date that is not there makes the others look wrong too.
      const half = issues.some(({ code }) => code === "invalid_type" || code === "invalid_format");
      return fail(half ? "Falta una fecha, o no está entera." : issues[0]!.message);
    }
    setBusy(true);
    setError("");
    try {
      await onSave(read.data);
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : "No se ha podido guardar.");
    }
  };

  const pick = (label: string, on: (id: string) => boolean, onPick: (id: string) => void, full = false) => (
    <div className="grid gap-4">
      {goalsFor(LEVEL[draft.who as Who]).map((family) => (
        <div key={family.id} role="group" aria-label={`${label} ${family.name}`}>
          <p aria-hidden="true" className="mb-1.5 font-semibold">{family.name}</p>
          <div className="flex flex-wrap gap-1.5">
            {family.exercises.map(({ id }) => (
              <Choice key={id} on={on(id)} disabled={full && !on(id)} onClick={() => onPick(id)}>
                {nameOf(id)}
              </Choice>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <ClubDialog open label={`La temporada de ${name}`} keep onClose={onClose} className="w-[min(760px,calc(100%-24px))]">
      <div
        style={groupVars(look)}
        className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
      >
        <Cloth look={look} />
        <h2 className="relative text-[28px] font-bold leading-tight lg:text-[34px]">Cuéntame cómo es {name}</h2>
        <ClubButton tone="onGroup" className="relative" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 p-5 sm:p-7">
        <Part title="¿Quiénes son?">
          {sports.includes("gaf") ? (
            <div role="group" aria-label="¿Quiénes son?" className="grid grid-cols-2 gap-2">
              {PLAY_LEVELS.map((who) => (
                <button
                  key={who}
                  type="button"
                  aria-pressed={draft.who === who}
                  onClick={() => choose(who)}
                  className="min-h-14 rounded-[18px] bg-club-fill px-4 py-2.5 text-left aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                >
                  <b className="block text-lg font-semibold leading-tight">{WHO_WORDS[who]}</b>
                  <span className="text-[15px] leading-snug">{HINTS[who]}</span>
                </button>
              ))}
            </div>
          ) : null}
          {ready.map(({ title, short, all }) => (
              <div key={title} role="group" aria-label={title} className="rounded-[18px] bg-club-fill p-4">
                <p aria-hidden="true" className="font-semibold">{title}</p>
                <div className={cn("mt-2.5 grid gap-1.5", short ? "grid-cols-5 sm:grid-cols-10" : "grid-cols-2 sm:grid-cols-3")}>
                  {all.map((who, index) => (
                    <Choice key={who} on={draft.who === who} label={WHO_WORDS[who]} className={cn("bg-club-bg", short && "px-0 text-center")} onClick={() => choose(who)}>
                      {short ? index + 1 : rhythmicOf(who)!.category.name.replace("Conjunto ", "")}
                    </Choice>
                  ))}
                </div>
              </div>
          ))}
          {programmes.map(({ sport: of, five: together = false, title, about, source, levels }) => (
            <div key={title} role="group" aria-label={title} className="rounded-[18px] bg-club-fill p-4">
              <p aria-hidden="true" className="font-semibold">{title}</p>
              <p className="mt-0.5 text-[15px] text-club-soft">
                {about}{" "}
                <a href={source.href} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
                  {source.text}
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {levels.map(({ name: called, stage }) => (
                  <Choice
                    key={called}
                    on={written && sport === of && draft.own?.name === called && draft.own.five === together}
                    className="bg-club-bg"
                    onClick={() => write(of, { name: called, stage, five: together })}
                  >
                    {called}
                  </Choice>
                ))}
              </div>
              {levels.filter(({ name: called }) => written && sport === of && draft.own?.name === called && draft.own.five === together).map(({ name: called, ages, up, least }) =>
                ages || up || least ? (
                  <p key={called} className="mt-2.5 font-semibold">
                    {[ages, up ? `Para subir: ${up}` : "", least ? `Puntos mínimos: ${least}` : ""].filter(Boolean).join(". ")}.
                  </p>
                ) : null
              )}
            </div>
          ))}
          <div role="group" aria-label="Otro nivel" className="rounded-[18px] bg-club-fill p-4">
            <p className="font-semibold">{programmes.length || ready.length ? "Otro nivel u otra liga" : "Compiten"}</p>
            <p className="mt-0.5 text-[15px] text-club-soft">Le pones el nombre y dices cuánto llevan. La lista de elementos ya viene puesta.</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(["gaf", "gam", "gr"] as const).filter((one) => sports.includes(one)).flatMap((of) =>
                (of === "gr" ? [false, true] : [false]).map((together) => (
                  <Choice
                    key={`${of} ${together}`}
                    on={other && sport === of && draft.own?.five === together}
                    className="bg-club-bg"
                    onClick={() => write(of, { name: "Nuestro nivel", stage: 2, five: together })}
                  >
                    {of === "gaf" ? "En femenina" : of === "gam" ? "En masculina" : together ? "En conjunto" : "En individual"}
                  </Choice>
                ))
              )}
            </div>
            {other && draft.own ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 font-semibold">
                  Cómo se llama
                  <input
                    className={fieldClass}
                    value={draft.own.name}
                    maxLength={OWN_NAME_MOST}
                    onChange={(event) => {
                      const own = { ...draft.own!, name: event.target.value };
                      // The name of a level that another group already has brings its list, unless she has changed hers.
                      change({ own, ...(untouched ? { asks: [...given(sport, own)] } : {}) });
                    }}
                  />
                </label>
                <label className="grid gap-1.5 font-semibold">
                  Cuánto llevan compitiendo
                  <select className={fieldClass} value={draft.own.stage} onChange={(event) => write(sport, { ...draft.own!, stage: Number(event.target.value) })}>
                    {EXPERIENCE.map(([stage, text]) => (
                      <option key={stage} value={stage}>
                        {text}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
          {written ? (
            <p className="rounded-[18px] bg-club-fill p-4">
              {from
                ? `La lista es la de ${from.group}, que ya tenéis hecha para este nivel. Lo que cambies aquí no toca la de ese grupo.`
                : `${untouched ? "La lista de cada aparato ya viene puesta. Es de Zaltyko, hecha con la guía por edades de la Federación Internacional. " : ""}${without ? `${without} ` : ""}${untouched ? "Después de guardar, compárala con tu reglamento y cambia lo que no coincida. Vale para los demás grupos del mismo nivel." : "La lista es la que este grupo ya tiene."}`}
            </p>
          ) : null}
          {category || (written && sport === "gr") ? (
            <div role="group" aria-label={five ? "¿Con qué compiten?" : "¿Qué ejercicios preparan?"} className="grid gap-2">
              <p aria-hidden="true" className="font-semibold">{five ? "¿Con qué compiten?" : "¿Qué ejercicios preparan?"}</p>
              <div className="flex flex-wrap gap-1.5">
                {RHYTHMIC_APPARATUS.map((app) => {
                  const on = prepared.includes(app);
                  const full = !five && !on && prepared.length >= EXERCISES_MOST;
                  return (
                    <Choice key={app} on={on} disabled={full} onClick={() => change({ exercises: five ? [app] : on && prepared.length > 1 ? prepared.filter((one) => one !== app) : on ? [app] : [...prepared, app] })}>
                      {RHYTHMIC_WORDS[app]}
                    </Choice>
                  );
                })}
              </div>
              {category && rhythmic?.of === "MX" ? (
                <p className="text-club-soft">
                  Es para gimnastas {category.born.startsWith("de") ? category.born : `de ${category.born}`}. Los años se cuentan el 31 de diciembre, y los aparatos cambian: míralos en tu convocatoria.
                </p>
              ) : category ? (
                <p className="text-club-soft">
                En 2027 son las de {category.born}, por año de nacimiento. {RHYTHMIC_WORDS[category.apparatus]} en el Nacional Base{category.cup ? ` y ${RHYTHMIC_WORDS[category.cup].toLowerCase()} en la Copa Base` : ""}. Dura {category.time}.
                </p>
              ) : null}
            </div>
          ) : null}
        </Part>
        <Part title="¿Qué días entrenan?">
          <div role="group" aria-label="¿Qué días entrenan?" className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((day, index) => (
              <Choice key={day} on={draft.days.includes(index + 1)} label={day} className="px-0 text-center" onClick={() => change({ days: toggled(draft.days, index + 1).sort() })}>
                {day === "miércoles" ? "X" : day.charAt(0).toUpperCase()}
              </Choice>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Count label="Minutos" value={draft.minutes} by={5} range={minutesFor(draft.who)} onChange={amount("minutes")} />
            <Count label="Gimnastas" value={draft.girls} by={1} range={CLASS_GIRLS} onChange={amount("girls")} />
            <Count label={sport === "gam" ? "Años del más pequeño" : "Años de la más pequeña"} value={draft.youngest} by={1} range={SEASON_AGES} onChange={amount("youngest")} />
          </div>
        </Part>
        <Part title="¿Qué fechas tenéis?">
          <div className="grid gap-3 sm:grid-cols-2">
            <DateField label="Empiezan" value={draft.from} onChange={(from) => move({ from })} />
            <DateField label="Terminan" value={draft.to} onChange={(to) => move({ to })} />
            {draft.who === "peques" ? null : <DateField label={base ? "Día que compiten" : "Clase abierta, si hay"} value={draft.main ?? ""} onChange={compete} />}
            {base ? <TextField label="Competición principal" value={draft.name} onChange={(name) => change({ name, mainEvent: undefined })} /> : null}
          </div>
          {base ? <p className="text-club-soft">El plan se cuenta hacia atrás desde el día que compiten. {written ? (programmes.find((one) => isNamed(draft.own, sport, [one]))?.when ?? "") : rhythmic?.of === "MX" ? MEXICO_WHEN : WHEN[five ? "conjunto" : sport]}</p> : null}
        </Part>
        {base ? (
          <Part title="¿Compiten antes en algún sitio?" hint={`${local === "Competición" ? "Otra competición" : `El ${local.toLowerCase()}`}, un control del club. Antes de cada una, el plan baja la carga.`}>
            <ul className="grid gap-4 empty:hidden">
              {draft.meets.map((one, index) => {
                const put = (next: Partial<(typeof draft.meets)[number]>) => change({ meets: draft.meets.map((other, at) => (at === index ? { ...other, event: undefined, ...next } : other)) });
                return (
                  <li key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-end">
                    <TextField label="Qué es" value={one.name} onChange={(name) => put({ name })} />
                    <DateField label="Día" value={one.date} onChange={(date) => put({ date })} />
                    <ClubButton tone="soft" aria-label={`Quitar ${one.name}`} className="justify-self-start" onClick={() => change({ meets: draft.meets.filter((_, at) => at !== index) })}>
                      Quitar
                    </ClubButton>
                  </li>
                );
              })}
            </ul>
            {draft.meets.length < MEETS_MOST ? (
              <ClubButton tone="soft" className="justify-self-start" onClick={() => change({ meets: [...draft.meets, { name: draft.meets.length ? "Control" : local, date: "" }] })}>
                Añadir competición
              </ClubButton>
            ) : null}
          </Part>
        ) : null}
        <Part title="¿Cuándo no hay clase?" hint="Las vacaciones cambian de un sitio a otro: míralas en tu calendario.">
          <ul className="grid gap-4">
            {draft.off.map((one, index) => {
              const put = (next: Partial<(typeof draft.off)[number]>) => change({ off: draft.off.map((other, at) => (at === index ? { ...other, ...next } : other)) });
              return (
                <li key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <TextField label="Qué es" value={one.name} onChange={(text) => put({ name: text })} />
                  <DateField label="Del" value={one.from} onChange={(from) => put({ from, ...(one.to < from ? { to: from } : {}) })} />
                  <DateField label="Al" value={one.to} onChange={(to) => put({ to })} />
                  <ClubButton tone="soft" aria-label={`Quitar ${one.name}`} className="justify-self-start" onClick={() => change({ off: draft.off.filter((_, at) => at !== index) })}>
                    Quitar
                  </ClubButton>
                </li>
              );
            })}
          </ul>
          {draft.off.length < SEASON_OFF_MOST ? (
            <ClubButton
              tone="soft"
              className="justify-self-start"
              onClick={() => {
                const day = plus(isDay(draft.from) && draft.from > today ? draft.from : today, 14);
                change({ off: [...draft.off, { name: "Sin clase", from: day, to: day }] });
              }}
            >
              Añadir días sin clase
            </ClubButton>
          ) : null}
        </Part>
        {draft.who === "iniciacion" ? (
          <Part title="¿Qué te gustaría que saliera?" hint={`Hasta ${SEASON_WISH_MOST === 3 ? "tres" : SEASON_WISH_MOST}. El año se ordena para llegar.`}>
            {pick("Me gustaría:", (id) => draft.wish.includes(id), (id) => change({ wish: toggled(draft.wish, id) }), draft.wish.length >= SEASON_WISH_MOST)}
          </Part>
        ) : null}
        {draft.who === "peques" || base ? null : (
          <Part
            title="¿Qué les sale ya?"
            hint={
              usual
                ? "Hemos marcado lo que suele traer un grupo así. Quita lo que no y añade lo que sí."
                : `Lo que casi todas hacen solas${going && !fresh ? ", a día de hoy" : ""}. Si marcas algo, sus pasos de antes se dan por hechos.`
            }
          >
            {pick(
              "Ya sale:",
              (id) => known.has(id),
              (id) => {
                setUsual(false);
                // Without a step, what comes after it does not come out either.
                change({ known: known.has(id) ? [...known].filter((one) => one !== id && !withSteps(stepsOf(one)).has(id)) : [...known, id] });
              }
            )}
          </Part>
        )}
        {onRemove ? (
          removing ? (
            <div role="group" aria-label="Quitar la temporada" className="grid gap-3 rounded-[18px] bg-club-fill p-4">
              <p className="text-lg font-semibold">¿Quitar la temporada de {name}?</p>
              <p>Se pierde lo que has contestado aquí{base ? " y lo que has marcado de cada elemento" : ""}. Los planes de sus clases se quedan como están.</p>
              <div className="flex flex-wrap gap-2">
                <ClubButton
                  tone="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRemove();
                    } catch (cause) {
                      fail(cause instanceof Error ? cause.message : "No se ha podido quitar.");
                    }
                  }}
                >
                  Quitarla
                </ClubButton>
                <ClubButton tone="ghost" disabled={busy} onClick={() => setRemoving(false)}>
                  No, dejarla
                </ClubButton>
              </div>
            </div>
          ) : (
            <ClubButton tone="ghost" className="justify-self-start px-0" onClick={() => setRemoving(true)}>
              Quitar la temporada
            </ClubButton>
          )
        ) : null}
      </div>
      <div className="sticky bottom-0 grid gap-2 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
        <p ref={alert} role="alert" tabIndex={-1} className="font-semibold text-club-due outline-none empty:hidden">
          {error}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <ClubButton onClick={() => void save()} disabled={busy}>
            {busy ? "Guardando…" : "Guardar y ver el año"}
          </ClubButton>
          <p role="status" className="min-w-0 flex-1 basis-40 leading-snug">
            {said}
          </p>
        </div>
        {going && !fresh ? <p className="text-[15px] text-club-soft">{kept && draft.from !== kept.from ? "Al cambiar el día en que empiezan se hace entera otra vez, también lo que ya ha pasado." : base ? "El plan cambia desde esta semana. Lo que ya ha pasado se queda como estaba." : "El año se rehace desde esta semana, con lo que ya les sale."}</p> : null}
        {/* Another level asks for other routines: hers do not go with it. */}
        {answers.routines && draft.who !== answers.who ? <p className="text-[15px] font-semibold text-club-due">Los ejercicios que has cambiado son de {WHO_WORDS[answers.who]}. Con otro nivel empiezan de nuevo.</p> : null}
      </div>
    </ClubDialog>
  );
}

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div>
        <h3 className="text-xl font-semibold">{title}</h3>
        {hint ? <p className="mt-1 text-club-soft">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Choice({ on, label, disabled, className, onClick, children }: { on: boolean; label?: string; disabled?: boolean; className?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("min-h-12 rounded-[14px] bg-club-fill px-3.5 py-2 text-left font-semibold leading-tight disabled:opacity-55 aria-pressed:bg-club-ink aria-pressed:text-club-bg", className)}
    >
      {children}
    </button>
  );
}

function Count({ label, value, by, range, onChange }: { label: string; value: number; by: number; range: { min: number; max: number }; onChange: Dispatch<SetStateAction<number>> }) {
  const move = (step: number) => onChange((now) => Math.min(range.max, Math.max(range.min, now + step)));
  return (
    <div role="group" aria-label={`${label}: ${value}`} className="grid gap-1.5">
      <p className="font-semibold">{label}</p>
      <div className="flex items-center gap-2 justify-self-start rounded-full bg-club-fill p-1.5">
        <Step label={`${label}: ${by} menos`} sign="−" onClick={() => move(-by)} />
        <output className="min-w-[64px] text-center font-club-display text-[28px] font-bold leading-none">{value}</output>
        <Step label={`${label}: ${by} más`} sign="+" onClick={() => move(by)} />
      </div>
    </div>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass} />
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} type="text" maxLength={OFF_NAME_MOST} value={value} onChange={(event) => onChange(upper(event.target.value))} className={fieldClass} />
    </div>
  );
}
