"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { answersToday, type SeasonAnswers } from "@/modules/group-season/domain/answers";
import { buildSeason } from "@/modules/group-season/domain/season";
import { dayText, headline, listed, lower, nameOf, upper, WEEKDAYS, WHO_WORDS } from "@/modules/group-season/domain/words";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { SeasonAsked, SeasonBlocks } from "./SeasonBlocks";
import { SeasonClassDialog } from "./SeasonClassDialog";
import { SeasonForm } from "./SeasonForm";
import { WeekDays, WeekPanel } from "./SeasonWeek";
import { SeasonYear } from "./SeasonYear";

export interface GroupSeasonProps {
  organizationId: string;
  locationId: string;
  group: { id: string; name: string };
  look: LeotardLook;
  today: string;
  /** What is saved. `answers` is null when it is no longer understood. */
  saved: { answers: SeasonAnswers | null; revision: number } | null;
  /** What the form opens with when there is no season, or when the last one is over. */
  start: SeasonAnswers;
  /** The next classes of the group that are in the timetable. */
  sessions: ReadonlyArray<{ id: string; date: string }>;
  back: { href: string; label: string };
}

const json = { "content-type": "application/json" };

/** The year of a group: what is worked on each week, and what of it arrives in time. */
export function GroupSeason({ organizationId, locationId, group, look, today, saved, start, sessions, back }: GroupSeasonProps) {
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
  const url = `/api/v1/owner/groups/${group.id}/season`;

  // The page was read again and somebody else has changed it: what is on the screen is theirs now.
  useEffect(() => {
    const read = saved?.revision ?? null;
    if (sending.current || read === revision.current || (read !== null && revision.current !== null && read < revision.current)) return;
    revision.current = read;
    kept.current = saved?.answers ?? null;
    setAnswers(kept.current);
  }, [saved]);

  const season = useMemo(() => (answers ? buildSeason(answers) : null), [answers]);

  // The year is dealt again and the button that was pressed may be drawn in another block: whoever goes with the keyboard goes with it.
  useEffect(() => {
    const mark = marked.current;
    marked.current = null;
    if (!mark || (document.activeElement && document.activeElement !== document.body)) return;
    const [same] = Array.from(document.querySelectorAll<HTMLElement>(`[data-mark="${mark}"]`)).filter((one) => !one.closest("details:not([open])"));
    (same ?? title.current)?.focus({ preventScroll: !same });
  }, [answers]);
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
    if (!answers || !season) return;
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

  const saveForm = async (next: SeasonAnswers) => {
    await sending.current;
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
  const request = answers;
  const one = season?.weeks[shown];

  return (
    <>
      <p className="mb-2">
        <Link href={back.href} className="inline-flex min-h-11 items-center gap-1.5 px-1 font-semibold underline-offset-4 hover:underline">
          <ClubIcon name="anterior" className="-rotate-90" />
          {back.label}
        </Link>
      </p>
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
            <p className="relative mt-3 text-lg">
              {group.name}
              {group.name.toLowerCase() === WHO_WORDS[request.who].toLowerCase() ? "" : `, ${WHO_WORDS[request.who]}`}.{" "}
              {upper(listed(request.days.map((day) => WEEKDAYS[day - 1]!)))}, {request.minutes} minutos, {request.girls === 1 ? "1 gimnasta" : `${request.girls} gimnastas`}.
              {over ? ` Terminó el ${dayText(request.to)}.` : ""}
            </p>
            {closed ? null : (
              <div className="relative mt-5 flex flex-wrap gap-2">
                <ClubButton tone="onGroup" onClick={() => setForm(over ? "next" : "now")}>
                  {over ? "Preparar la siguiente" : "Cambiar los datos"}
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
          <WhereItComesFrom />
        </>
      ) : null}

      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
      {form ? (
        <SeasonForm
          name={group.name}
          look={look}
          answers={form === "now" && answers ? answersToday(answers, today) : start}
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
}

const SOURCES: ReadonlyArray<readonly [string, string, string, string]> = [
  ["Se cuenta hacia atrás desde el día que compiten.", "Consejo de un entrenador, no un estudio.", "Dave Tilley", "https://shiftmovementscience.com/periodization2/"],
  ["Primero los pasos, después el elemento, luego unir y al final el ejercicio.", "", "Special Olympics, página 14", "https://special-olympics.be/wp-content/uploads/2022/08/specialolympics_artisticgymnastics.pdf#page=14"],
  ["Unas semanas que suben y una suave.", "Lo hacen muchos entrenadores; está poco estudiado.", "Dave Tilley", "https://shiftmovementscience.com/periodization2/"],
  ["Medio ejercicio, de 2 a 4 veces por semana, antes de los enteros.", "Para gimnastas que compiten.", "Gymnastics BC, página 6", "https://www.gymbc.org/media/lipd1gyc/strength-and-conditioning-manual-2020.pdf#page=6"],
  ["El ejercicio, decidido unas semanas antes, y la última semana, menos veces.", "Fuente floja: una web comercial.", "CalifGym", "https://califgymnastics.com/gymnastics-meet-preparation/"],
  ["Lo que no está casi dominado no compite.", "", "Programa de la FIG, página 122", "https://gymnastics.sport/site/pages/education/agegroup-wag-manual-e.pdf#page=122"],
  ["Lo que pide cada nivel Base, y el punto que resta lo que falta.", "", "RFEG, programa 2027, páginas 4 a 7", "https://rfegimnasia.es/wp-content/uploads/2026/11/GAF_PROGRAMA-TECNICO_2027-14oct.pdf#page=4"],
  ["Los peques, por bloques de unas ocho semanas.", "", "Clases GymFun, federación australiana", "https://www.sportaus.gov.au/__data/assets/pdf_file/0019/1004473/GymFun-Skills-Release-1-LessonPlans.pdf"],
];

/** What a manual says, and what is only ours: she has to know which is which. */
function WhereItComesFrom() {
  return (
    <details className="mt-9 rounded-[22px] bg-club-fill p-4 sm:p-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xl font-bold [&::-webkit-details-marker]:hidden">
        De dónde sale el reparto
        <ClubIcon name="siguiente" />
      </summary>
      <p className="mt-3 max-w-[76ch] text-lg">
        <b className="font-semibold">Lo propone Zaltyko, y es donde más falta hace tu ojo:</b> cuántas semanas se trabaja cada cosa, no más de tres
        cosas nuevas a la vez y solo una boca abajo, la voltereta antes que el pino, y que lo que ya sale vuelva por turnos.
      </p>
      <ul className="mt-4 grid gap-x-10 gap-y-4 md:grid-cols-2">
        {SOURCES.map(([rule, note, name, href]) => (
          <li key={rule}>
            <b className="block font-semibold">{rule}</b>
            <span className="text-club-soft">
              {note ? `${note} ` : ""}
              <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                {name}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
