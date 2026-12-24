import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { FamilyHome as Home, FamilyPart } from "@/modules/family-portal/application/family-home";
import {
  elementStatusLabels,
  type FamilySkillsView,
  type LevelStateView,
} from "@/modules/skill-levels/domain/skill-levels";

import { AttendanceDots } from "../attendance";
import { ClubButton } from "../controls";
import { HerGymnast } from "../gymnast/HerGymnast";
import { joinNames, money, scheduleText } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { Waiting } from "../Waiting";
import { FamilyAbsence } from "./FamilyAbsence";
import { FamilyQuestion } from "./FamilyQuestion";
import {
  absenceDays,
  agoName,
  asked,
  dayName,
  dayOf,
  feeName,
  firstName,
  headline,
  hourOf,
  isLate,
  nextDays,
  noticeTitle,
  saidBy,
  shortDay,
  totals,
} from "./words";

const PARTS: Record<FamilyPart, string> = { fees: "las cuotas", notices: "los avisos", skills: "los niveles" };
/** The words of the club, where a coach marks "Avisó". */
const CAME = { present: "Vino", late: "Llegó tarde", excused: "Avisó", absent: "Faltó" } as const;
/** A level is news for this long. */
const NEWS = 14 * 86_400_000;

interface FamilyHomeProps {
  home: Home;
  now: Date;
  /** Where her 3D gymnast is made. */
  makeHref?: string;
}

/** One gymnast as her family sees her. No state: it is painted in the server. */
export function FamilyHome({ home, now, makeHref }: FamilyHomeProps) {
  const { kids, overview, look, avatar, groupName, fees, feeOwners, skills, timezone, missing } = home;
  const { athlete, classes, upcomingSessions } = overview;
  // A coach can write down a notice for a class still to come: that is not attendance yet.
  const attendance = overview.attendance.filter(({ sessionStartsAt }) => new Date(sessionStartsAt) <= now);
  const first = firstName(athlete.displayName);
  const { title, detail } = headline(overview, groupName, now);
  const severalClubs = new Set(kids.map(({ academyName }) => academyName)).size > 1;
  const passed = (skills?.templates ?? [])
    .flatMap(({ levels }) => levels.flatMap((level) => level.passed ?? []))
    .filter(({ passedOn }) => now.getTime() - Date.parse(`${passedOn}T12:00:00Z`) < NEWS)
    .sort((one, other) => other.passedOn.localeCompare(one.passedOn))[0];
  const last = attendance.slice(0, 8);
  const late = last.filter(({ status }) => status === "late").length;
  const came = last.filter(({ status }) => status === "present").length + late;
  const usual = scheduleText(
    classes
      .filter(({ status }) => status !== "paused")
      .flatMap(({ weekdays }) =>
        weekdays.map(({ isoWeekday, startsAtLocal, endsAtLocal }) => ({
          weekday: isoWeekday,
          startsAt: startsAtLocal.slice(0, 5),
          endsAt: endsAtLocal.slice(0, 5),
        }))
      )
  );
  const cancelled = upcomingSessions
    .filter(({ status, endsAt }) => status === "cancelled" && new Date(endsAt) > now)
    .slice(0, 4);
  // The oldest one first: it is the one to pay before the others.
  const open = (fees?.fees.filter(({ pendingCents }) => pendingCents > 0) ?? []).reverse();
  // What the club waits an answer for goes on top, and only there.
  const pending = home.notices.filter(
    ({ question }) => question?.open && question.kids.some(({ answer }) => answer === null)
  );
  const notices = home.notices.filter((notice) => !pending.includes(notice));
  const unread = notices.some(({ readAt }) => !readAt);

  const urgent = Boolean(open.length || unread || passed);
  const side = (
    <div className="grid content-start gap-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      {fees ? (
        <Part title={kids.length > 1 ? "Cuotas de la familia" : "Cuotas"}>
          {open.length ? (
            <>
              <p className="font-club-display text-[34px] font-bold leading-none">
                {totals(open)
                  .map(({ currency, cents }) => money(cents, currency))
                  .join(" y ")}
              </p>
              <ul className="mt-2">
                {open.slice(0, 4).map((fee) => {
                  const overdue = isLate(fee, fees.timezone, now);
                  const owners = feeOwners[fee.invoiceId] ?? [];
                  return (
                    <li key={fee.invoiceId} className={overdue ? "font-semibold text-club-due" : "text-club-soft"}>
                      {feeName(fee, now)}
                      {owners.length ? ` de ${joinNames(owners.map(firstName))}` : ""}, {overdue ? "venció" : "hasta"}{" "}
                      el {shortDay(dayOf(fee.dueAt, fees.timezone), now)}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p>{fees.fees.length ? "Está todo pagado. Gracias." : "Todavía no hay ninguna."}</p>
          )}
          {fees.fees.length ? (
            <ClubButton asChild tone="soft" className="mt-3">
              <Link href="/familia/cuotas">Ver las cuotas</Link>
            </ClubButton>
          ) : null}
        </Part>
      ) : null}
      {notices.length ? (
        <Part title="Avisos del club">
          <ul className="grid gap-4">
            {notices.slice(0, 2).map((notice) => (
              <li key={notice.id}>
                <p className="break-words font-semibold">{noticeTitle(notice)}</p>
                <p className="line-clamp-3 whitespace-pre-line break-words">{notice.body}</p>
                {notice.question ? (
                  <p className="font-semibold">
                    {notice.question.kids.some(({ answer }) => answer)
                      ? `Contestado: ${saidBy(notice.question.kids)}`
                      : "Se cerró sin respuesta."}
                  </p>
                ) : null}
                <p className="text-club-soft">
                  {notice.readAt ? null : <b className="font-semibold text-club-ink">Nuevo. </b>}
                  {agoName(notice.createdAt, timezone, now)}
                </p>
              </li>
            ))}
          </ul>
          <ClubButton asChild tone="soft" className="mt-3">
            <Link href="/familia/avisos">Ver los avisos</Link>
          </ClubButton>
        </Part>
      ) : null}
      {passed ? (
        <section
          aria-label="Nivel superado"
          style={groupVars(look)}
          className="grid justify-items-start gap-3 rounded-[22px] bg-group-light p-5 text-club-paper-ink [--club-focus:var(--club-paper-ink)]"
        >
          <p className="text-lg">
            <b className="font-semibold">
              {first} ha superado {passed.levelName}
            </b>
            <span className="block text-base">El {dayName(passed.passedOn)}</span>
          </p>
          <ClubButton asChild tone="onGroup">
            <Link href={`/familia/gimnastas/${athlete.athleteId}/diplomas/${passed.id}`}>Ver su diploma</Link>
          </ClubButton>
        </section>
      ) : null}
    </div>
  );

  return (
    <>
      <header
        style={groupVars(look)}
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus-offset:3px] [--club-focus:#fff] lg:rounded-[30px] lg:p-9"
      >
        <Cloth look={look} />
        <div className="relative grid gap-5">
          {kids.length > 1 ? (
            <nav aria-label="Tus gimnastas" className="flex flex-wrap gap-1.5">
              {kids.map((kid) => (
                <Link
                  key={kid.athleteId}
                  href={`/familia/gimnastas/${kid.athleteId}`}
                  aria-current={kid.athleteId === athlete.athleteId ? "page" : undefined}
                  className="inline-flex min-h-12 items-center rounded-[14px] bg-[#0a062033] px-4 font-semibold aria-[current=page]:bg-club-paper aria-[current=page]:text-club-paper-ink"
                >
                  <Waiting>
                    {firstName(kid.name)}
                    {severalClubs ? `, ${kid.academyName}` : ""}
                  </Waiting>
                </Link>
              ))}
            </nav>
          ) : null}
          <div className={cn("flex flex-wrap items-center gap-y-4", avatar?.look ? "gap-x-4 sm:gap-x-7" : "gap-x-7")}>
            {avatar?.look ? (
              <HerGymnast look={avatar.look} leotard={look} name={first} className="h-[212px] w-[128px] sm:w-[150px] lg:h-[300px] lg:w-[216px]">
                <Leotard look={look} name={athlete.displayName} className="w-[76px] lg:w-[104px]" />
              </HerGymnast>
            ) : (
              <span className="shrink-0 rounded-[22px] bg-club-paper px-4 py-3.5">
                <Leotard look={look} name={athlete.displayName} className="w-[76px] lg:w-[104px]" />
              </span>
            )}
            <div className={cn("flex-1", avatar?.look ? "min-w-[min(6rem,100%)]" : "min-w-[230px]")}>
              <h1 className={cn("break-words font-bold leading-[1.05] sm:text-[34px] lg:text-[52px]", avatar?.look ? "text-[28px]" : "text-[34px]")}>
                {title}
              </h1>
              <p className="mt-2.5 text-lg leading-snug lg:text-xl">{detail}</p>
              {/* There is no gymnast in a singlet yet: a boy is not offered one in a leotard. */}
              {avatar && (avatar.look || look.shape === "leotard") ? (
                <ClubButton asChild tone="onGroup" className="mt-4">
                  <Link
                    href={makeHref ?? `/familia/gimnastas/${athlete.athleteId}/su-gimnasta`}
                    aria-label={avatar.look ? "Cambiar su gimnasta" : undefined}
                  >
                    {avatar.look ? "Cambiar" : "Crear su gimnasta"}
                  </Link>
                </ClubButton>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {pending.length ? (
        <section aria-label="El club te pregunta" className="mt-5 grid gap-3">
          {pending.map((notice) => (
            <div key={notice.id} className="rounded-[22px] border-2 border-club-ink p-5">
              <h2 className="break-words text-xl font-bold">{notice.title}</h2>
              <p className="mt-1 whitespace-pre-line break-words">{notice.body}</p>
              <FamilyQuestion noticeId={notice.id} title={notice.title} question={asked(notice.question)!} />
            </div>
          ))}
        </section>
      ) : null}

      {home.canTell ? <FamilyAbsence athleteId={athlete.athleteId} name={first} days={absenceDays(overview, now)} /> : null}

      {missing.length ? (
        <p role="alert" className="mt-5 rounded-2xl bg-club-fill px-4 py-3 font-semibold">
          Ahora mismo no podemos enseñarte {joinNames(missing.map((part) => PARTS[part]))}. Vuelve a abrir la página en
          un momento.
        </p>
      ) : null}

      {/* On a phone, what asks for something goes before what can wait. */}
      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div>
          <Part title="Sus próximos días">
            <ol style={groupVars(look)} className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {nextDays(upcomingSessions, timezone, now).map((day) => (
                <li
                  key={day.day}
                  aria-current={day.today ? "date" : undefined}
                  className={cn(
                    "grid min-h-[86px] content-start justify-items-center gap-1 rounded-[14px] px-0.5 py-2.5 text-center text-sm leading-tight",
                    day.sessions.some((session) => !session.cancelled)
                      ? "club-edge relative bg-group text-club-paper"
                      : "bg-club-fill",
                    day.today && "shadow-[0_0_0_3px_var(--club-bg),0_0_0_5px_var(--club-ink)]"
                  )}
                >
                  <span className="font-semibold">
                    <span className="block first-letter:uppercase">{day.name}</span>
                    {day.number}
                  </span>
                  {day.sessions.map((session) => (
                    <span key={session.id} className="font-bold sm:text-[15px]">
                      {session.cancelled ? <s>{session.hour}</s> : session.hour}
                      {session.cancelled ? <span className="sr-only"> cancelada</span> : null}
                    </span>
                  ))}
                </li>
              ))}
            </ol>
            {usual ? <p className="mt-3 text-club-soft">Su horario de siempre: {usual.toLowerCase()}.</p> : null}
            {cancelled.length ? (
              <ul className="mt-3 grid gap-1 font-semibold">
                {cancelled.map((session) => (
                  <li key={session.sessionId}>
                    El {dayName(dayOf(session.startsAt, session.timezone))} no hay clase de las{" "}
                    {hourOf(session.startsAt, session.timezone)}
                  </li>
                ))}
              </ul>
            ) : null}
          </Part>
        </div>
        {urgent ? side : null}
        <div className="grid content-start gap-10">
          <Part title="Asistencia">
            {last.length ? (
              <>
                <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <AttendanceDots marks={last.map(({ status }) => status).reverse()} />
                  <span aria-hidden="true">
                    Ha venido a <b>{came}</b> de {last.length}
                    {late ? `, ${late === 1 ? "una vez" : `${late} veces`} tarde` : ""}
                  </span>
                </p>
                <details className="mt-2">
                  <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
                    Ver clase por clase
                  </summary>
                  <ul>
                    {attendance.map((entry) => (
                      <li
                        key={entry.recordId}
                        className="flex min-h-11 items-center justify-between gap-3 border-t border-club-line py-1.5"
                      >
                        <span className="first-letter:uppercase">
                          {dayName(dayOf(entry.sessionStartsAt, entry.timezone))}
                        </span>
                        <span className={entry.status === "absent" ? "font-semibold text-club-due" : "text-club-soft"}>
                          {CAME[entry.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p className="text-club-soft">Todavía no se ha pasado lista en ninguna de sus clases.</p>
            )}
          </Part>
          {skills?.templates.length ? <Levels skills={skills} athleteId={athlete.athleteId} now={now} /> : null}
        </div>
        {urgent ? null : side}
      </div>
      <p className="mt-10 text-[15px] text-club-soft">
        Aquí ves lo que ha pasado desde el {shortDay(athlete.visibleSince, now)}.
      </p>
    </>
  );
}

function Levels({ skills, athleteId, now }: { skills: FamilySkillsView; athleteId: string; now: Date }) {
  return (
    <Part title="Niveles">
      <div className="grid gap-7">
        {skills.templates.map(({ template, levels, finished }) => {
          const current = levels.find((level) => level.current);
          return (
            <section key={template.id} aria-label={template.name}>
              {skills.templates.length > 1 ? <h3 className="mb-1.5 text-lg font-bold">{template.name}</h3> : null}
              {current ? (
                <Level level={current} />
              ) : (
                <p>{finished ? "Ha superado todos los niveles." : "Todavía no trabaja ningún nivel."}</p>
              )}
              <ul className="mt-3 empty:hidden">
                {levels.flatMap(({ id, name, passed }) =>
                  passed ? (
                    <li
                      key={id}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 border-t border-club-line"
                    >
                      <span>
                        <b className="font-semibold">{name}</b>, superado el {shortDay(passed.passedOn, now)}
                      </span>
                      <Link
                        href={`/familia/gimnastas/${athleteId}/diplomas/${passed.id}`}
                        aria-label={`Diploma de ${name}`}
                        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                      >
                        Diploma
                      </Link>
                    </li>
                  ) : (
                    []
                  )
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </Part>
  );
}

const MARK = {
  achieved: "bg-club-ink text-club-bg",
  in_progress: "shadow-[inset_0_0_0_2px_var(--club-ink)]",
  not_started: "bg-club-fill",
} as const;

function Level({ level }: { level: LevelStateView }) {
  const got = level.elements.filter(({ state }) => state.status === "achieved").length;
  return (
    <>
      <p>
        Trabaja en <b className="font-semibold">{level.name}</b>.{" "}
        {got ? `Ya domina ${got} de ${level.elements.length}.` : null}
      </p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {level.elements.map(({ id, name, state }) => (
          <li key={id} className={cn("rounded-xl px-3 py-2 text-[15px] font-medium", MARK[state.status])}>
            {name}
            <span className="sr-only">: {elementStatusLabels[state.status].toLowerCase()}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[15px] text-club-soft">Relleno, lo que ya domina. Con borde, lo que está aprendiendo.</p>
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
