"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { cn } from "@/lib/utils";
import type { getClassChoices, WeekClass } from "@/modules/scheduling/application/club-week";
import type { DaysOff } from "@/modules/scheduling/domain/days-off-reason";
import { addDays, isoWeekday, localDateOf } from "@/modules/scheduling/domain/calendar";

import { ClassBlock } from "../ClassBlock";
import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { EmptyStage } from "../EmptyStage";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { clock, minutesOfDay } from "../today/day";
import { ClassDetails } from "./ClassDetails";
import { CloseDays } from "./CloseDays";
import { NewClass, type NewClassSlot } from "./NewClass";
import {
  capital,
  classFlag,
  dayNumber,
  fullDay,
  hoursOf,
  hoursText,
  isOver,
  placeDay,
  WEEKDAYS,
  weekSpan,
  weekTitle,
  whoGives,
} from "./week";

export interface ClubScheduleProps {
  organizationId: string;
  coach: boolean;
  /** The site looked at; null is all of them. */
  locationId: string | null;
  /** Monday of the week. */
  from: string;
  today: string;
  readAt: string;
  classes: WeekClass[];
  sites: Array<{ id: string; name: string; timezone: string }>;
  choices: Awaited<ReturnType<typeof getClassChoices>> | null;
  canCreate: boolean;
  /** Ending a class for good. */
  canEnd?: boolean;
  /** The classes have a plan to write. */
  hasPlans?: boolean;
  /** Changing one day tells the families: only where that is on. */
  tellsFamilies: boolean;
  /** Closing the club some days, with the holidays ahead. Without it there is no such button. */
  holidays?: DaysOff[] | null;
  /** The demo: the clock stands still at `readAt`. */
  still?: boolean;
}

export function ClubSchedule(props: ClubScheduleProps) {
  const { organizationId, coach, locationId, from, today, readAt, classes, sites, choices, tellsFamilies, still } =
    props;
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const canCreate = props.canCreate && !readOnly && Boolean(choices);
  const [now, setNow] = useState(() => new Date(readAt));
  useEffect(() => {
    if (still) return;
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [still]);

  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const placed = days.map((date) => placeDay(classes, date));
  const [day, setDay] = useState(days.includes(today) ? today : from);
  const [seenWeek, setSeenWeek] = useState(from);
  if (seenWeek !== from) {
    setSeenWeek(from);
    setDay(days.includes(today) ? today : from);
  }
  const [openId, setOpenId] = useState<string | null>(null);
  const [slot, setSlot] = useState<NewClassSlot | null>(null);
  const [closing, setClosing] = useState(false);
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const open = classes.find(({ id }) => id === openId);
  /** What an open form needs done before it closes: ignore it while it saves, or tell what was left. */
  const onLeave = useRef<(() => void) | null>(null);
  const leave = () => {
    if (onLeave.current) return onLeave.current();
    setOpenId(null);
    setSlot(null);
    setClosing(false);
  };
  /** Something may have been saved: what is shown is read again. */
  const leaveAndRead = () => {
    setOpenId(null);
    setSlot(null);
    setClosing(false);
    router.refresh();
  };

  const href = (change: { date?: string; locationId?: string | null }) => {
    const query = new URLSearchParams({ organizationId });
    const site = change.locationId === undefined ? locationId : change.locationId;
    if (site) query.set("locationId", site);
    const date = change.date ?? from;
    if (date !== today) query.set("fecha", date);
    return `/owner/calendar?${query}`;
  };
  const changed = (text: string) => {
    setOpenId(null);
    setSlot(null);
    setClosing(false);
    setSaid(text);
    router.refresh();
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };

  // With all the sites together, each class says where it is.
  const says = (item: WeekClass) =>
    [whoGives(item), sites.length > 1 && !locationId ? item.locationName : ""].filter(Boolean);
  const block = (item: WeekClass, lines = true) => {
    const flag = classFlag(item, now);
    const rest = says(item);
    const hour = clock(item.startsAt, item.timezone);
    return {
      look: item.look,
      name: item.name,
      detail: (
        <>
          {flag ? (
            <span
              className={cn(
                "my-0.5 inline-block rounded-md px-1.5 font-bold",
                item.cancelled ? "bg-club-ink text-club-bg" : "bg-club-paper text-[#b3260f]"
              )}
            >
              {flag}
            </span>
          ) : null}
          {lines ? (
            (flag ? [[hour, ...rest].join(", ")] : [hour, ...rest]).map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))
          ) : (
            <span className="block truncate">{rest.join(", ")}</span>
          )}
        </>
      ),
      worn: item.cancelled || isOver(item, now),
      "aria-label": `${item.name}, ${fullDay(localDateOf(item.startsAt, item.timezone)).toLowerCase()} ${hoursText(item)}. ${[flag, ...rest].filter(Boolean).join(". ")}`,
      onClick: () => setOpenId(item.id),
    };
  };
  const newOn = (date: string, hour?: number): NewClassSlot => ({
    from: date < today ? today : date,
    isoWeekday: isoWeekday(date),
    hour: hour ?? 17,
  });

  const weekdays = placed.slice(0, 5);
  const { from: first, to: last } = hoursOf(weekdays);
  const row = Math.max(58, Math.round(460 / (last - first)));
  const top = (minutes: number) => (minutes / 60 - first) * row;
  const minute = minutesOfDay(
    now,
    (sites.find(({ id }) => id === locationId) ?? sites[0])?.timezone ?? "Europe/Madrid"
  );
  const round =
    "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill text-club-ink hover:bg-club-fill-2";
  const agenda = placed[days.indexOf(day)] ?? [];

  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-end gap-x-4 gap-y-3 lg:mb-[22px]">
        <div className="w-full min-w-0 lg:w-auto lg:flex-1">
          <h1 className="text-[31px] font-bold lg:text-[40px]">{weekTitle(from, today)}</h1>
          <p className="mt-1.5 text-club-soft">
            {weekSpan(from)}
            {classes.length ? `, ${classes.length} ${classes.length === 1 ? "clase" : "clases"}` : ""}
          </p>
        </div>
        <nav aria-label="Cambiar de semana" className="flex items-center gap-1.5">
          <Link href={href({ date: addDays(from, -7) })} aria-label="Semana anterior" className={round}>
            <ClubIcon name="siguiente" className="rotate-90" />
          </Link>
          <Link href={href({ date: addDays(from, 7) })} aria-label="Semana siguiente" className={round}>
            <ClubIcon name="siguiente" className="-rotate-90" />
          </Link>
          {days.includes(today) ? null : (
            <ClubButton asChild tone="ghost">
              <Link href={href({ date: today })}>Ir a esta semana</Link>
            </ClubButton>
          )}
        </nav>
        {canCreate ? (
          <ClubButton
            className={cn("hidden", classes.length > 0 && "lg:inline-flex")}
            onClick={() => setSlot(newOn(days.includes(today) ? today : from))}
          >
            Crear una clase
          </ClubButton>
        ) : null}
      </div>

      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>

      {sites.length > 1 ? (
        <nav aria-label="Sede" className="mb-3.5 flex flex-wrap gap-1.5">
          {[...(coach ? [] : [{ id: null, name: "Todas las sedes" }]), ...sites].map((site) => (
            <Link
              key={site.id ?? "all"}
              href={href({ locationId: site.id })}
              aria-current={site.id === locationId ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
            >
              {site.name}
            </Link>
          ))}
        </nav>
      ) : null}

      {classes.length === 0 ? (
        <EmptyStage
          of="horario"
          title="Semana sin clases"
          actions={
            canCreate ? (
              <ClubButton onClick={() => setSlot(newOn(days.includes(today) ? today : from))}>Crear una clase</ClubButton>
            ) : null
          }
        >
          <p>
            {coach
              ? "Aquí verás las tuyas cuando te pongan en una."
              : canCreate
                ? "Para crear una, di qué grupo, qué días y a qué hora."
                : "Prueba con otra semana."}
          </p>
        </EmptyStage>
      ) : null}

      {/* Phone: one day at a time. */}
      <div className={cn("lg:hidden", classes.length === 0 && "hidden")}>
        <div role="group" aria-label="Día" className="flex gap-1">
          {days.map((date, index) => (
            <button
              key={date}
              type="button"
              aria-pressed={date === day}
              aria-label={`${fullDay(date)}, ${placed[index]!.length || "sin"} ${placed[index]!.length === 1 ? "clase" : "clases"}`}
              onClick={() => setDay(date)}
              className={cn(
                "grid min-h-[60px] flex-1 content-center justify-items-center rounded-[14px] bg-club-fill font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg",
                date === today && "text-club-go"
              )}
            >
              {capital(WEEKDAYS[index]!.slice(0, 3))}
              <span className="text-sm font-medium">{dayNumber(date)}</span>
              <span
                aria-hidden="true"
                className={cn("mt-0.5 h-1.5 w-1.5 rounded-full bg-current", !placed[index]!.length && "invisible")}
              />
            </button>
          ))}
        </div>
        <h2 className="mb-2.5 mt-5 text-xl font-bold">{day === today ? "Hoy" : fullDay(day)}</h2>
        {agenda.length ? (
          <ul className="grid gap-2">
            {agenda.map(({ item }) => (
              <li key={item.id} className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-2">
                <time dateTime={item.startsAt} className="font-club-display text-lg font-bold leading-tight">
                  {clock(item.startsAt, item.timezone)}
                  <span className="block text-sm font-medium text-club-soft [font-family:inherit]">
                    {clock(item.endsAt, item.timezone)}
                  </span>
                </time>
                <ClassBlock {...block(item, false)} className="min-h-16 w-full px-4" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-club-soft">{coach ? "Este día no tienes clases." : "Este día no hay clases."}</p>
        )}
        {canCreate ? (
          <ClubButton tone="soft" className="mt-3 w-full" onClick={() => setSlot(newOn(day))}>
            Crear una clase {`el ${WEEKDAYS[days.indexOf(day)]}`}
          </ClubButton>
        ) : null}
      </div>

      {/* Wide: the five days, and the weekend below. */}
      <div className={cn("hidden", classes.length > 0 && "lg:block")}>
        <div className="grid grid-cols-[46px_repeat(5,minmax(0,1fr))] gap-2">
          <div aria-hidden="true" className="relative mt-9 text-sm text-club-soft">
            {Array.from({ length: last - first + 1 }, (_, index) => (
              <span key={index} className="absolute -translate-y-1/2" style={{ top: index * row }}>
                {(first + index) % 24}:00
              </span>
            ))}
          </div>
          {weekdays.map((items, index) => {
            const date = days[index]!;
            return (
              <section key={date} aria-label={fullDay(date)} className="min-w-0">
                <h2 className={cn("mb-2.5 h-[26px] text-lg font-bold", date === today && "text-club-go")}>
                  {capital(WEEKDAYS[index]!)}
                  <span className="ml-1.5 text-base font-medium text-club-soft [font-family:inherit]">
                    {dayNumber(date)}
                  </span>
                </h2>
                <div
                  className="relative rounded-[18px]"
                  style={{
                    height: (last - first) * row,
                    background: `repeating-linear-gradient(var(--club-fill) 0 ${row - 2}px, var(--club-bg) 0 ${row}px)`,
                  }}
                >
                  {canCreate
                    ? Array.from({ length: last - first }, (_, hour) => first + hour)
                        .filter(
                          (hour) => !items.some(({ from: start, to }) => start < hour * 60 + 45 && to > hour * 60 + 15)
                        )
                        .map((hour) => (
                          // A shortcut for the mouse: "Crear una clase" is the way for everybody.
                          <button
                            key={hour}
                            type="button"
                            tabIndex={-1}
                            aria-hidden="true"
                            onClick={() => setSlot(newOn(date, hour))}
                            style={{ top: top(hour * 60), height: row }}
                            className="group absolute inset-x-0 grid place-items-center rounded-[14px]"
                          >
                            <span className="grid h-[38px] w-[38px] place-items-center rounded-full bg-club-go text-club-go-ink opacity-0 transition-opacity group-hover:opacity-100">
                              <ClubIcon name="mas" />
                            </span>
                          </button>
                        ))
                    : null}
                  {/* Behind the classes: it does not cross out a name. */}
                  {date === today && minute >= first * 60 && minute <= last * 60 ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-x-1 h-[3px] rounded bg-club-ink"
                      style={{ top: top(minute) - 1 }}
                    />
                  ) : null}
                  <ul>
                    {items.map(({ item, from: start, to, lane, lanes }) => (
                      <li
                        key={item.id}
                        className="absolute p-px"
                        style={{
                          top: top(start) + 1,
                          height: ((to - start) / 60) * row - 2,
                          left: `${(100 / lanes) * lane}%`,
                          width: `${100 / lanes}%`,
                        }}
                      >
                        <ClassBlock wrap {...block(item)} className="h-full min-h-0 w-full" />
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            );
          })}
        </div>
        {[5, 6]
          .filter((index) => placed[index]!.length)
          .map((index) => (
            <section key={index} aria-label={fullDay(days[index]!)} className="mt-6">
              <h2 className={cn("mb-2.5 text-lg font-bold", days[index] === today && "text-club-go")}>
                {capital(WEEKDAYS[index]!)}
                <span className="ml-1.5 text-base font-medium text-club-soft [font-family:inherit]">
                  {dayNumber(days[index]!)}
                </span>
              </h2>
              <ul className="flex flex-wrap gap-2">
                {placed[index]!.map(({ item }) => (
                  <li key={item.id}>
                    <ClassBlock wrap {...block(item)} className="min-h-16 w-[232px] px-4" />
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>

      {coach ? null : (
        <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
          {props.holidays && !readOnly ? (
            <ClubButton tone="soft" onClick={() => setClosing(true)}>
              Cerrar unos días
            </ClubButton>
          ) : null}
          <Link
            href={`${href({})}&vista=month`}
            className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
          >
            Ver el mes entero
          </Link>
        </p>
      )}

      <ClubDialog
        open={Boolean(open)}
        onClose={leave}
        label={open ? `Clase de ${open.name}` : "Clase"}
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {open ? (
          <ClassDetails
            key={open.id}
            item={open}
            organizationId={organizationId}
            coach={coach}
            now={now}
            canChange={!coach && !readOnly}
            tellsFamilies={tellsFamilies}
            hasCoaches={Boolean(choices?.coaches)}
            canEnd={canCreate && Boolean(props.canEnd)}
            hasPlan={props.hasPlans}
            onClose={leave}
            onLeave={onLeave}
            onLeaveAndRead={leaveAndRead}
            onChanged={changed}
          />
        ) : null}
      </ClubDialog>
      <ClubDialog open={closing} onClose={leave} label="Cerrar unos días" className="m-auto max-h-[calc(100dvh-24px)]">
        {closing ? (
          <CloseDays
            organizationId={organizationId}
            sites={locationId ? sites.filter(({ id }) => id === locationId) : sites}
            severalSites={sites.length > 1}
            today={today}
            holidays={props.holidays ?? []}
            onClose={leave}
            onLeave={onLeave}
            onLeaveAndRead={leaveAndRead}
            onDone={changed}
          />
        ) : null}
      </ClubDialog>
      <ClubDialog
        open={Boolean(slot)}
        onClose={leave}
        label="Crear una clase"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {slot && choices ? (
          <NewClass
            organizationId={organizationId}
            slot={slot}
            today={today}
            groups={locationId ? choices.groups.filter((group) => group.locationId === locationId) : choices.groups}
            coaches={choices.coaches}
            onClose={leave}
            onLeave={onLeave}
            onLeaveAndRead={leaveAndRead}
            onCreated={changed}
          />
        ) : null}
      </ClubDialog>
    </>
  );
}
