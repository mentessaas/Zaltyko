"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { answersToday, competes, draftOf, savedFrom, type SeasonAnswers, type SeasonDraft } from "@/modules/group-season/domain/answers";
import { buildMacroSeason, withAsk, withMark, withPick, withRoutines, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { elementOf } from "@/modules/group-season/domain/macro/code";
import type { Track } from "@/modules/group-season/domain/macro/macro";
import { knownAs, type WrittenList } from "@/modules/group-season/domain/macro/own";
import { sportOf, type Sport } from "@/modules/group-season/domain/macro/programme";
import { buildSeason } from "@/modules/group-season/domain/season";
import { dayText, headline, listed, lower, nameOf, upper, WEEKDAYS, whoText } from "@/modules/group-season/domain/words";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { MacroScreen } from "./macro/MacroScreen";
import { RoutineScreen } from "./routines/RoutineScreen";
import { SeasonAsked, SeasonBlocks } from "./SeasonBlocks";
import { SeasonClassDialog } from "./SeasonClassDialog";
import { SeasonForm } from "./SeasonForm";
import { SeasonLibrary } from "./SeasonLibrary";
import { SeasonSources, type Source } from "./SeasonSources";
import { WeekDays, WeekPanel } from "./SeasonWeek";
import { SeasonYear } from "./SeasonYear";
import { SeasonCountry } from "./words-of-country";

export interface GroupSeasonProps {
  organizationId: string;
  locationId: string;
  group: { id: string; name: string };
  look: LeotardLook;
  today: string;
  /** What is saved. `answers` is null when it is no longer understood. */
  saved: { answers: SeasonAnswers | null; revision: number } | null;
  /** What the form opens with when there is no season, or when the last one is over. */
  start: SeasonDraft;
  /** Where the club is: each federation has its own programme. */
  country: string | null;
  /** What this group can prepare, by its discipline. */
  sports: readonly Sport[];
  /** The next classes of the group that are in the timetable. */
  sessions: ReadonlyArray<{ id: string; date: string }>;
  /** The levels that other groups of the club have already made theirs. */
  written?: readonly WrittenList[];
  back: { href: string; label: string };
  /** The same season seen in its two pages: the plan of the year, and what they take to the competition. */
  showing?: "year" | "routines";
  pages: { year: string; routines: string };
  /** Missing where the club does not have the library of elements. */
  library?: { animations: boolean };
  /** An element that she brings from the library to this season. */
  element?: { apparatus: string; fig: string };
}

const json = { "content-type": "application/json" };

/** The year of a group: what is worked on each week, and what of it arrives in time. */
export function GroupSeason({ organizationId, locationId, group, look, today, saved, start, country, sports, sessions, written, back, showing = "year", pages, library, element }: GroupSeasonProps) {
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  // The frame says why; the server says no again.
  const closed = policy.status === "ready" && policy.readOnly;
  const [answers, setAnswers] = useState(saved?.answers ?? null);
  const [form, setForm] = useState<"now" | "next" | null>(null);
  const [week, setWeek] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const revision = useRef(saved?.revision ?? null);
  /** What the server has, and the taps that wait for their turn: only the last one is sent. */
  const kept = useRef(saved?.answers ?? null);
  const waiting = useRef<SeasonAnswers | null>(null);
  const sending = useRef<Promise<void> | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const marked = useRef<string | null>(null);
  /** A line that moves takes the focus with it, although its place still has a button. */
  const follows = useRef(false);
  const url = `/api/v1/owner/groups/${group.id}/season`;

  // The page was read again and somebody else has changed it: what is on the screen is theirs now.
  useEffect(() => {
    const read = saved?.revision ?? null;
    if (sending.current || read === revision.current || (read !== null && revision.current !== null && read < revision.current)) return;
    revision.current = read;
    kept.current = saved?.answers ?? null;
    setAnswers(kept.current);
  }, [saved]);

  // One kind of season or the other, by the level that she said.
  const season = useMemo(() => (answers && !competes(answers) ? buildSeason(answers) : null), [answers]);
  const macro = useMemo(() => (answers && competes(answers) ? buildMacroSeason(answers) : null), [answers]);

  // The year is dealt again and the button that was pressed may be drawn in another block: whoever goes with the keyboard goes with it.
  useEffect(() => {
    const mark = marked.current;
    const moves = follows.current && document.activeElement instanceof HTMLElement && document.activeElement.dataset.mark;
    marked.current = null;
    follows.current = false;
    if (!mark || (document.activeElement && document.activeElement !== document.body && !moves)) return;
    const [same] = Array.from(document.querySelectorAll<HTMLElement>(`[data-mark="${mark}"]`)).filter((one) => !one.closest("details:not([open])"));
    // At the end of its way, the button that goes back.
    const here = same?.matches(":disabled") ? same.parentElement?.querySelector<HTMLElement>("button:not(:disabled)") : same;
    (here ?? title.current)?.focus({ preventScroll: !here });
  }, [answers]);
  /** Only women's artistic has its competition routines, and in the levels of the RFEG: they are judged by what its programme says. */
  const women = macro !== null && sportOf(macro.plan.input.level) === "gaf" && !macro.plan.input.level.own;
  const over = answers !== null && today > answers.to;
  // The week of the next class there is.
  const now = season ? Math.max(0, season.weeks.findIndex(({ classes }) => classes.some(({ date }) => date >= today))) : 0;
  const shown = season ? Math.min(week ?? (over ? season.weeks.length - 1 : now), season.weeks.length - 1) : 0;

  const put = async (next: SeasonAnswers) => {
    const { revision: written } = await clubRequest<{ revision: number }>(url, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ organizationId, locationId, expectedRevision: revision.current, answers: next }),
    });
    revision.current = written;
    kept.current = next;
  };

  /** One after the other, and of several quick taps only where they end. */
  const send = (next: SeasonAnswers, mark: string) => {
    waiting.current = next;
    sending.current ??= (async () => {
      try {
        while (waiting.current) {
          const last = waiting.current;
          waiting.current = null;
          await put(last);
        }
        router.refresh();
      } catch (cause) {
        waiting.current = null;
        marked.current = mark;
        setAnswers(kept.current);
        setNotice(`No se ha guardado. ${errorText(cause)}`);
      } finally {
        sending.current = null;
      }
    })();
  };

  const mark = (id: string, kind: "out" | "more") => {
    if (!answers || competes(answers) || !season) return;
    const was = kind === "out" ? id in answers.out : Boolean(answers.more[id]);
    const without = <T,>(marks: Record<string, T>) => Object.fromEntries(Object.entries(marks).filter(([one]) => one !== id));
    const next = {
      ...answers,
      out: { ...without(answers.out), ...(!was && kind === "out" ? { [id]: today } : {}) },
      more: { ...without(answers.more), ...(!was && kind === "more" ? { [id]: 1 } : {}) },
    };
    const before = new Set(season.later.map((one) => one.id));
    const lost = buildSeason(next).later.filter((one) => !before.has(one.id)).map((one) => lower(nameOf(one.id)));
    const pressed = `${id} ${kind}`;
    marked.current = pressed;
    setAnswers(next);
    setNotice(
      was
        ? "Como estaba."
        : `${kind === "out" ? `${nameOf(id)} ya sale. Su sitio es para lo siguiente.` : `${nameOf(id)} sigue unas semanas más y lo demás se corre.`}${lost.length ? ` Ahora no llega ${listed(lost)}.` : ""}`
    );
    send(next, pressed);
  };

  /** Of who competes: she marks an element, or chooses another one, and the plan is made again from this week. */
  const remake = (next: MacroAnswers, pressed: string, said: string, called?: { id: string; name: string }) => {
    if (!macro) return;
    const lateIn = ({ plan }: typeof macro) => new Map(plan.tracks.filter(({ late }) => late).map(({ id, said: own }) => [id, lower(id === called?.id ? called.name : own)]));
    const [was, is] = [lateIn(macro), lateIn(buildMacroSeason(next))];
    /** What she has just added is told by itself, and not with what stops arriving because of it. */
    const added = pressed === "ask" ? called?.id : undefined;
    const lost = [...is].filter(([id]) => !was.has(id) && id !== added).map(([, name]) => name);
    const won = [...was].filter(([id]) => !is.has(id)).map(([, name]) => name);
    marked.current = pressed;
    setAnswers(next);
    setNotice([added && is.has(added) ? `${said.slice(0, -1)}, pero con el tiempo que queda no llega.` : said, lost.length ? `Ahora no llega ${listed(lost)}.` : "", won.length ? `Ahora sí llega ${listed(won)}.` : ""].filter(Boolean).join(" "));
    send(next, pressed);
  };

  /** A routine: the plan of the year stays as it was. */
  const compose = (next: MacroAnswers, pressed: string, said: string) => {
    marked.current = pressed;
    follows.current = true;
    setAnswers(next);
    setNotice(said);
    send(next, pressed);
  };

  const saveForm = async (written: SeasonAnswers) => {
    await sending.current;
    const next = savedFrom(written, form === "now" ? kept.current : null, today);
    try {
      await put(next);
    } catch (cause) {
      throw new Error(errorText(cause));
    }
    setAnswers(next);
    setWeek(null);
    setForm(null);
    setNotice("Temporada guardada.");
    router.refresh();
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      title.current?.focus({ preventScroll: true });
    });
  };
  const remove = async () => {
    await sending.current;
    try {
      await clubRequest(url, { method: "DELETE", headers: json, body: JSON.stringify({ organizationId, locationId, expectedRevision: revision.current }) });
    } catch (cause) {
      throw new Error(errorText(cause));
    }
    revision.current = null;
    kept.current = null;
    setAnswers(null);
    setForm(null);
    setNotice("Temporada quitada.");
    router.refresh();
  };

  const planOf = (date: string) => {
    const session = sessions.find((one) => one.date === date);
    return session ? `/owner/attendance/plan?${new URLSearchParams({ organizationId, locationId, sessionId: session.id })}` : null;
  };
  const request = answers && !competes(answers) ? answers : null;
  const one = season?.weeks[shown];
  const about = answers
    ? `${group.name}${group.name.toLowerCase() === whoText(answers).toLowerCase() ? "" : `, ${whoText(answers)}`}. ${upper(listed(answers.days.map((day) => WEEKDAYS[day - 1]!)))}, ${answers.minutes} minutos, ${answers.girls === 1 ? "1 gimnasta" : `${answers.girls} gimnastas`}.${over ? ` Terminó el ${dayText(answers.to)}.` : ""}`
    : "";
  const change = { label: over ? "Preparar la siguiente" : "Cambiar los datos", open: () => setForm(over ? "next" : "now") };

  const onMark =
    macro && !closed && !over
      ? ({ id, said }: Track, mark: number) => remake(withMark(macro.answers, id, mark, today), `${id} mark`, `${said}: ${mark} sobre 4. El plan sigue desde ahí.`)
      : undefined;
  const onPick =
    macro && !closed && !over
      ? ({ id }: Track, fig: string, name = elementOf(id, fig)?.name ?? fig) => remake(withPick(macro.answers, id, fig, today), `${id} pick`, `${name}, en su sitio.`, { id, name })
      : undefined;

  const onAsk =
    macro && !closed && !over
      ? (id: string, on: boolean, name: string) => remake(withAsk(macro.answers, id, on, today), "ask", on ? `${name}, en la temporada.` : `${name}, fuera de la temporada.`, { id: on ? knownAs(id) : "", name })
      : undefined;
  const club = useMemo(() => ({ organizationId, locationId }), [organizationId, locationId]);

  const page = (
    <>
      <p className="mb-2 print:hidden">
        <Link href={back.href} className="inline-flex min-h-11 items-center gap-1.5 px-1 font-semibold underline-offset-4 hover:underline">
          <ClubIcon name="anterior" className="-rotate-90" />
          {back.label}
        </Link>
      </p>
      {macro && women && showing === "routines" ? (
        <RoutineScreen
          season={macro}
          look={look}
          about={about}
          today={today}
          titleRef={title}
          seasonHref={pages.year}
          onRoutines={closed || over ? undefined : (routines, pressed, said) => compose(withRoutines(macro.answers, routines), pressed, said)}
          onMark={onMark}
          onPick={onPick}
        />
      ) : macro ? (
        <MacroScreen
          season={macro}
          look={look}
          about={about}
          today={today}
          titleRef={title}
          planOf={planOf}
          routinesHref={women ? pages.routines : undefined}
          onChange={closed ? undefined : change.open}
          changeLabel={change.label}
          onMark={onMark}
          onPick={onPick}
          onAsk={onAsk}
          docsHref={`/owner/documentos?${new URLSearchParams({ organizationId })}`}
        />
      ) : (
      <section
        style={groupVars(look)}
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-4 pt-5 text-club-paper [--club-focus:#ffffff] sm:p-7 lg:rounded-[30px] lg:p-10 data-[empty=true]:flex data-[empty=true]:min-h-[52vh] data-[empty=true]:flex-col data-[empty=true]:justify-center"
        data-empty={!season}
      >
        <Cloth look={look} />
        <h1 ref={title} tabIndex={-1} className="relative max-w-[20ch] text-balance break-words text-[clamp(33px,5vw,60px)] font-bold leading-none outline-none">
          {request && season ? headline(request, season) : `El curso de ${group.name}`}
        </h1>
        {request && season ? (
          <>
            <p className="relative mt-3 text-lg">{about}</p>
            {closed ? null : (
              <div className="relative mt-5 flex flex-wrap gap-2">
                <ClubButton tone="onGroup" onClick={change.open}>
                  {change.label}
                </ClubButton>
              </div>
            )}
            <SeasonYear request={request} season={season} week={shown} today={today} onWeek={setWeek} />
            <WeekPanel request={request} season={season} week={shown} onWeek={setWeek} />
          </>
        ) : (
          <>
            <p className="relative mt-3 max-w-[46ch] text-lg">
              Di qué nivel son, qué días entrenan y qué fechas tenéis. Zaltyko reparte el año, semana a semana, y cada día lleva su clase.
            </p>
            {saved && !saved.answers ? <p className="relative mt-3 font-semibold">La que había ya no se puede leer. Prepárala otra vez.</p> : null}
            {closed ? null : (
              <div className="relative mt-6">
                <ClubButton tone="onGroup" onClick={() => setForm("next")}>
                  Preparar la temporada
                </ClubButton>
              </div>
            )}
          </>
        )}
      </section>
      )}

      {request && season && one ? (
        <>
          <WeekDays week={one} planOf={planOf} onClass={setOpen} />
          <SeasonAsked request={request} season={season} />
          <SeasonBlocks
            request={request}
            season={season}
            week={shown}
            today={today}
            onMark={closed || over ? undefined : mark}
            onWeek={(next) => {
              setWeek(next);
              window.scrollTo({ top: 0 });
              title.current?.focus({ preventScroll: true });
            }}
          />
          <SeasonSources
            ours="cuántas semanas se trabaja cada cosa, no más de tres cosas nuevas a la vez y solo una boca abajo, la voltereta antes que el pino, y que lo que ya sale vuelva por turnos."
            sources={SOURCES}
          />
        </>
      ) : null}

      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
      {form ? (
        <SeasonForm
          name={group.name}
          look={look}
          answers={form === "now" && answers ? draftOf(competes(answers) ? answers : answersToday(answers, today)) : start}
          country={country}
          sports={sports}
          written={written}
          kept={form === "now" ? answers : null}
          today={today}
          fresh={form === "next"}
          onSave={saveForm}
          onRemove={form === "now" ? remove : undefined}
          onClose={() => setForm(null)}
        />
      ) : null}
      {open !== null && request && one?.classes[open] ? (
        <SeasonClassDialog request={request} week={one} index={open} look={look} plan={planOf(one.classes[open]!.date)} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
  const whole = library ? (
    <SeasonLibrary
      club={club}
      animations={library.animations}
      arriving={
        element && macro
          ? {
              ...element,
              sport: sportOf(macro.plan.input.level),
              taken: macro.plan.tracks.filter(({ kind }) => kind !== "next").flatMap(({ fig }) => fig?.split(/ [+/] /) ?? []),
              onTake: onAsk && ((id, name) => onAsk(id, true, name)),
              // The address loses it without asking for the page again: what has just been added may still be on its way.
              onSeen: () => window.history.replaceState(null, "", pages.year),
            }
          : undefined
      }
    >
      {page}
    </SeasonLibrary>
  ) : (
    page
  );
  return <SeasonCountry.Provider value={country}>{whole}</SeasonCountry.Provider>;
}

const SOURCES: readonly Source[] = [
  ["Primero los pasos, después el elemento.", "", "Special Olympics, página 14", "https://special-olympics.be/wp-content/uploads/2022/08/specialolympics_artisticgymnastics.pdf#page=14"],
  ["Unas semanas que suben y una suave.", "Lo hacen muchos entrenadores; está poco estudiado.", "Dave Tilley", "https://shiftmovementscience.com/periodization2/"],
  ["Los peques, por bloques de unas ocho semanas.", "", "Clases GymFun, federación australiana", "https://www.sportaus.gov.au/__data/assets/pdf_file/0019/1004473/GymFun-Skills-Release-1-LessonPlans.pdf"],
];
