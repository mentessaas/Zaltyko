"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { TodaySnapshotSaver } from "@/components/attendance/TodaySnapshotSaver";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";
import type { NextStep as Step } from "@/modules/owner-dashboard/application/club-next-step";
import type { ClubPending } from "@/modules/owner-dashboard/application/club-pending";

import { AddToPhone } from "../AddToPhone";
import { ClubIcon } from "../ClubIcon";
import { EmptyStage } from "../EmptyStage";
import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import type { ProgressTools } from "../progress/ProgressDialog";
import { ClassPanel } from "./ClassPanel";
import { classDay, clock, dayTitle, firstToOpen, isFarAhead, longDate, missesList, nextAfter } from "./day";
import { DayBoard } from "./DayBoard";
import { NextStep } from "./NextStep";
import { type SaveList, useRollCalls } from "./use-roll-calls";

export interface ClubTodayProps {
  organizationId: string;
  /** Today, plus any class of another day opened on its own. */
  classes: ClubClass[];
  /** What can be written down after the list. */
  tools?: ProgressTools & { plan: boolean };
  /** Asked for in the address. */
  openId?: string | null;
  readAt: string;
  timezone: string;
  pending: ClubPending | null;
  links: { schedule: string; requests: string; fees: string; camps?: string };
  /** What the club has not set up yet: one is offered at a time. */
  steps?: readonly Step[];
  stepLinks?: Record<Step, string>;
  /** The demo: the clock stands still and a list goes here instead of to the server. */
  practice?: SaveList;
  /** Painted over the list this phone kept: nothing else can be asked. */
  offline?: boolean;
  /** The club is half set up and she can finish it. */
  setup?: { step: "lista" | "horario"; href: string } | null;
}

/** Which class of another day is open: the server sends it again on every read. */
function keepInAddress(classId: string | null) {
  const url = new URL(window.location.href);
  if (classId) url.searchParams.set("sessionId", classId);
  else url.searchParams.delete("sessionId");
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

export function ClubToday({
  organizationId,
  classes: fromServer,
  tools,
  openId,
  readAt,
  timezone,
  pending,
  links,
  steps = [],
  stepLinks,
  practice,
  offline = false,
  setup,
}: ClubTodayProps) {
  const [now, setNow] = useState(() => new Date(readAt));
  const clockNow = () => (practice ? new Date(readAt) : new Date());
  const [chosen, setChosen] = useState<string | null>(openId ?? null);
  const calls = useRollCalls({
    organizationId,
    classes: fromServer,
    practice,
    // A phone left open since yesterday starts the day again.
    onReturn: () => {
      if (longDate(clockNow(), timezone) === longDate(new Date(readAt), timezone)) return;
      keepInAddress(null);
      setChosen(null);
    },
  });
  const all = calls.classes.filter((item) => item.today);
  // A coach has her classes; those of the others stay below, for the day she stands in for one.
  const today = all.filter((item) => !item.ofOthers);
  const others = all.filter((item) => item.ofOthers);
  const [editing, setEditing] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const onScreen = useRef<string | null>(null);
  const current = calls.classes.find((item) => item.id === chosen) ?? firstToOpen(today, now);
  const lost = Boolean(openId) && !fromServer.some((item) => item.id === openId);

  useEffect(() => {
    if (practice) return;
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [practice]);

  // The class that opens by itself stays open while the clock moves on.
  useEffect(() => {
    onScreen.current = current?.id ?? null;
    if (current && current.id !== chosen) setChosen(current.id);
  }, [chosen, current]);

  const goToPanel = (scroll: boolean) => {
    // After the new panel is painted: what had the focus may be gone.
    requestAnimationFrame(() => {
      if (scroll) panel.current?.scrollIntoView({ block: "start" });
      panel.current?.focus({ preventScroll: true });
    });
  };
  const open = (item: ClubClass) => {
    keepInAddress(item.today ? null : item.id);
    setChosen(item.id);
    setEditing(null);
    goToPanel(true);
  };

  const missing = calls.classes.find((item) => item.id === pending?.missingListId && missesList(item, now));

  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-0.5 lg:mb-[22px]">
        <h1 className="text-balance text-[31px] font-bold lg:text-[40px]">{!today.length && others.length ? "Hoy no tienes clases" : dayTitle(today, now)}</h1>
        <p className="text-club-soft">
          {longDate(now, timezone)}, {clock(now.toISOString(), timezone)}
        </p>
      </div>

      {lost ? (
        <p role="status" className="mb-3.5 rounded-2xl bg-club-fill px-4 py-3">
          Esa clase ya no está disponible.
        </p>
      ) : null}

      {current ? (
        <div ref={panel} tabIndex={-1} className="scroll-mt-3 outline-none">
          <ClassPanel
            key={current.id}
            organizationId={organizationId}
            item={current}
            tools={tools}
            now={now}
            marks={calls.marksOf(current)}
            editing={editing === current.id}
            saving={calls.isSaving(current.id)}
            changed={calls.hasTaps(current.id)}
            notice={calls.noticeOf(current)}
            next={current.ofOthers ? undefined : nextAfter(today, current, now)}
            onMark={(gymnastId, mark) => calls.mark(current.id, gymnastId, mark)}
            onSave={() => {
              const { id } = current;
              // Once saved it is no longer missing: the address keeps it here.
              if (!current.today || classDay(current, clockNow()) === "Ayer") keepInAddress(id);
              void calls.save(current, { onlyTapped: isFarAhead(current, clockNow()) }).then((done) => {
                if (!done) return;
                setEditing((open) => (open === id ? null : open));
                if (onScreen.current === id) goToPanel(false);
              });
            }}
            onEdit={() => {
              setEditing(current.id);
              goToPanel(false);
            }}
            onCancel={() => {
              calls.forget(current.id);
              setEditing(null);
              goToPanel(false);
            }}
            onOpen={open}
          />
        </div>
      ) : (
        <EmptyStage
          of="hoy"
          title={others.length ? "Hoy no te toca" : setup ? (setup.step === "lista" ? "Trae a tus gimnastas" : "¿Cuándo entrena cada grupo?") : "Hoy se descansa"}
          actions={
            <ClubButton asChild>
              {setup ? (
                <Link href={setup.href}>{setup.step === "lista" ? "Pegar mi lista" : "Poner el horario"}</Link>
              ) : (
                <Link href={links.schedule}>Ver el horario</Link>
              )}
            </ClubButton>
          }
        >
          <p>
            {setup
              ? setup.step === "lista"
                ? "Pega tu lista de gimnastas y aquí tendrás la primera lista para pasar."
                : "Pon los días y las horas de tus grupos y aquí tendrás la primera lista para pasar."
              : others.length
                ? "Si vas a cubrir a alguien, abre su clase aquí abajo."
                : "El día que haya clase, aquí podrás pasar lista."}
          </p>
        </EmptyStage>
      )}

      {today.length ? <DayBoard classes={today} now={now} currentId={current?.id} onOpen={open} /> : null}
      {others.length ? (
        <details className="group mt-6" open={current?.ofOthers || !today.length || undefined}>
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold text-club-soft hover:text-club-ink [&::-webkit-details-marker]:hidden">
            {others.length === 1 ? "1 clase más, de otra persona" : `${others.length} clases más, de otras personas`}
            <ClubIcon name="siguiente" className="h-5 w-5 group-open:rotate-180" />
          </summary>
          <DayBoard classes={others} now={now} currentId={current?.id} onOpen={open} title="Las demás clases" />
        </details>
      ) : null}

      {pending ? <Pending pending={pending} missing={missing} now={now} links={links} onOpen={open} /> : null}

      {practice || offline ? null : (
        <>
          <NextStep organizationId={organizationId} steps={steps} hrefs={stepLinks}>
            <AddToPhone why="Pasas lista con un toque, y si no hay cobertura se guarda y se envía sola." />
          </NextStep>

          {/* Keeps today's lists on the phone and sends what was waiting. */}
          <TodaySnapshotSaver
            academyId={organizationId}
            source="owner"
            className="mt-9 flex items-center gap-2 text-sm text-club-soft lg:hidden"
            text="Puedes pasar lista aunque te quedes sin cobertura."
          />
        </>
      )}
    </>
  );
}

/** Whole amounts without cents: "376 €". */
const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);

function Pending({
  pending,
  missing,
  now,
  links,
  onOpen,
}: {
  pending: ClubPending;
  missing?: ClubClass;
  now: Date;
  links: ClubTodayProps["links"];
  onOpen: (item: ClubClass) => void;
}) {
  const owed = (pending.owed ?? []).filter(({ families }) => families > 0);
  const families = owed.reduce((sum, line) => sum + line.families, 0);
  const others = pending.missingLists - 1;
  const { request } = pending;
  const { camp } = pending;
  if (!pending.requests && !missing && !families && !(camp && links.camps)) return null;

  const row = "flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-club-line py-3";
  const text = "min-w-[150px] flex-1";
  const badge = "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-club-fill text-club-soft";
  return (
    <section aria-labelledby="club-pending" className="mt-9">
      <h2 id="club-pending" className="mb-3.5 text-2xl font-bold">
        Pendiente
      </h2>
      <ul>
        {pending.requests ? (
          <li className={row}>
            <span className={badge}>
              <ClubIcon name="gimnastas" />
            </span>
            <div className={text}>
              <b className="block text-[17px] font-semibold">
                {request
                  ? request.line ?? `${request.name}${request.birthYear ? `, de ${request.birthYear},` : ""} quiere probar`
                  : `${pending.requests} ${pending.requests === 1 ? "solicitud" : "solicitudes"} para probar`}
              </b>
              <span className="text-club-soft">
                {request ? `Lo pide ${request.askedBy}` : "Esperan respuesta"}
                {request && pending.requests > 1 ? `. Y ${pending.requests - 1} más` : ""}
              </span>
            </div>
            <ClubButton asChild tone="soft">
              <Link href={links.requests}>{pending.requests === 1 ? "Ver solicitud" : "Ver solicitudes"}</Link>
            </ClubButton>
          </li>
        ) : null}
        {missing ? (
          <li className={row}>
            <Leotard look={missing.look} />
            <div className={text}>
              <b className="block text-[17px] font-semibold">Falta la lista de {missing.name}</b>
              <span className="text-club-soft">
                {classDay(missing, now)}, {clock(missing.startsAt, missing.timezone)}
                {missing.coachNames[0] ? `, con ${missing.coachNames[0]}` : ""}
                {others > 0 ? `. Después, ${others === 1 ? "otra" : `otras ${others}`} de esta semana` : ""}
              </span>
            </div>
            <ClubButton tone="soft" onClick={() => onOpen(missing)}>
              Pasarla
            </ClubButton>
          </li>
        ) : null}
        {camp && links.camps ? (
          <li className={row}>
            <span className={badge}>
              <ClubIcon name="horario" />
            </span>
            <div className={text}>
              <b className="block text-[17px] font-semibold">Decide si sale «{camp.name}»</b>
              <span className="text-club-soft">Hay {camp.in} de {camp.minimum} para que salga</span>
            </div>
            <ClubButton asChild tone="soft">
              <Link href={links.camps.replace("campus", `campus/${camp.id}`)}>Decidir</Link>
            </ClubButton>
          </li>
        ) : null}
        {families ? (
          <li className={row}>
            <span className={badge}>
              <ClubIcon name="cobros" />
            </span>
            <div className={text}>
              <b className="block text-[17px] font-semibold">
                {families === 1 ? "Una familia debe la cuota" : `${families} familias deben la cuota`}
              </b>
              <span className="text-club-soft">
                Suman {owed.map((line) => money(line.cents, line.currency)).join(" y ")}
              </span>
            </div>
            <ClubButton asChild tone="soft">
              <Link href={links.fees}>Ir a Cobros</Link>
            </ClubButton>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
