"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type MutableRefObject } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type {
  CoachRef,
  SessionCoachesView,
  SessionCoachesWriteResult,
} from "@/modules/coach-assignment/domain/coach-assignment";
import { zonedWallTimeToUtc } from "@/modules/family-access/domain/family-access-contract";
import type { SlotChange } from "@/modules/scheduling/application/class-slot-service";
import type { WeekClass } from "@/modules/scheduling/application/club-week";
import { isoWeekday, localDateOf } from "@/modules/scheduling/domain/calendar";

import { ClubIcon } from "../ClubIcon";
import { ClubButton, Segmented } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { clock } from "../today/day";
import { CloseClass } from "./CloseClass";
import { CoachPicker, DayPicker, fieldClass, HourFields, toggled } from "./fields";
import { clashText } from "./clash";
import {
  dayAndMonth,
  dayNumber,
  everyWeekday,
  fullDay,
  hasStarted,
  hoursText,
  isOver,
  listed,
  missesList,
} from "./week";

interface ClassDetailsProps {
  item: WeekClass;
  organizationId: string;
  coach: boolean;
  now: Date;
  canChange: boolean;
  /** One day can be changed, and its families are told. */
  tellsFamilies: boolean;
  hasCoaches: boolean;
  /** Its plan can be written and read. */
  hasPlan?: boolean;
  /** Ending the class for good, with its places and its fees. */
  canEnd?: boolean;
  onClose: () => void;
  /** Filled in while closing is not just closing. */
  onLeave: MutableRefObject<(() => void) | null>;
  onLeaveAndRead: () => void;
  onChanged: (text: string) => void;
}

const json = { "content-type": "application/json" };
const sameSet = (one: readonly string[], other: readonly string[]) =>
  one.length === other.length && one.every((id) => other.includes(id));

/** A class of the week: its list, and what the direction can change of it. */
export function ClassDetails(props: ClassDetailsProps) {
  const { item, organizationId, coach, now, canChange, onClose } = props;
  const date = localDateOf(item.startsAt, item.timezone);
  const started = hasStarted(item, now);
  // One day only while it is still to come; every week only from a class at its weekly hour.
  const oneDay = !started && !item.cancelled && (props.tellsFamilies || props.hasCoaches);
  const reaches: Reach[] = canChange
    ? [...(item.weekly ? ["week" as const] : []), ...(oneDay ? ["day" as const] : [])]
    : [];
  const list = new URLSearchParams({ organizationId, locationId: item.locationId, sessionId: item.id });
  const [changing, setChanging] = useState(false);
  const count = `${item.gymnasts} ${item.gymnasts === 1 ? "gimnasta" : "gimnastas"}`;

  return (
    <>
      <header
        style={groupVars(item.look)}
        className="relative overflow-clip bg-group px-4 pb-5 pt-5 sm:px-6 text-club-paper [--club-focus-offset:3px] [--club-focus:#fff]"
      >
        <Cloth look={item.look} />
        <div className="relative flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[30px] font-bold">{item.name}</h2>
            <p className="mt-1.5">
              {fullDay(date)}, {hoursText(item)}
            </p>
            <p>
              {[
                item.locationName,
                item.coachNames?.length
                  ? `con ${listed(item.coachNames)}`
                  : item.coachNames
                    ? "sin nadie asignado"
                    : "",
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#ffffff2e] hover:bg-[#ffffff4a]"
          >
            <ClubIcon name="cerrar" />
          </button>
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
        {item.cancelled ? (
          <p className="text-lg">Esta clase está cancelada.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <p className="min-w-[150px] flex-1 text-lg">
              {item.gymnasts === 0
                ? started
                  ? "No hay nadie en su lista."
                  : "Todavía no hay nadie en su lista."
                : missesList(item, now)
                  ? `${count}. Nadie ha pasado la lista.`
                  : `${count}.`}
            </p>
            {item.gymnasts ? (
              <ClubButton asChild tone={changing ? "soft" : "go"}>
                <Link href={`${coach ? "/owner/attendance" : "/owner"}?${list}`}>
                  {!started
                    ? "Apuntar quién no viene"
                    : isOver(item, now) && item.recorded
                      ? "Ver la lista"
                      : "Pasar lista"}
                </Link>
              </ClubButton>
            ) : null}
          </div>
        )}
        {!changing && (reaches.length || (props.hasPlan && !item.cancelled)) ? (
          <div className="flex flex-wrap gap-2">
            {props.hasPlan && !item.cancelled ? (
              <ClubButton asChild tone="soft">
                <Link href={`/owner/attendance/plan?${list}`}>Plan de la clase</Link>
              </ClubButton>
            ) : null}
            {reaches.length ? (
              <ClubButton tone="soft" onClick={() => setChanging(true)}>
                Cambiar la clase
              </ClubButton>
            ) : null}
          </div>
        ) : null}
        {reaches.length && changing ? <ChangeClass {...props} date={date} reaches={reaches} /> : null}
      </div>
    </>
  );
}

type Reach = "day" | "week";

function ChangeClass({
  item,
  organizationId,
  tellsFamilies,
  hasCoaches,
  canEnd,
  now,
  onLeave,
  onLeaveAndRead,
  onChanged,
  date,
  reaches,
}: ClassDetailsProps & { date: string; reaches: Reach[] }) {
  const id = useId();
  const before = {
    date,
    isoWeekday: isoWeekday(date),
    start: clock(item.startsAt, item.timezone),
    end: clock(item.endsAt, item.timezone),
  };
  const [reach, setReach] = useState<Reach>(reaches[0]!);
  /** The hour is saved; only who gives it is missing. */
  const [moved, setMoved] = useState<{ sessionId: string; text: string } | null>(null);
  const [when, setWhen] = useState(before);
  const [staff, setStaff] = useState<SessionCoachesView | null>(null);
  const [staffError, setStaffError] = useState("");
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [ending, setEnding] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);
  const ask = (value: boolean) => {
    setError("");
    setAsking(value);
    requestAnimationFrame(() =>
      (value ? question.current : first.current?.querySelector<HTMLElement>("button"))?.focus()
    );
  };
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const keys = useRef(new Map<string, string>());
  const first = useRef<HTMLDivElement>(null);
  const keyFor = (body: string) => {
    if (!keys.current.has(body)) keys.current.set(body, commandKey("club-class-change"));
    return keys.current.get(body)!;
  };

  useEffect(() => first.current?.querySelector<HTMLElement>("button")?.focus(), []);
  useEffect(() => {
    if (!hasCoaches) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ organizationId, locationId: item.locationId });
    clubRequest<SessionCoachesView>(`/api/v1/owner/sessions/${item.id}/coaches?${query}`, { signal: controller.signal })
      .then((view) => {
        setStaff(view);
        setStaffError("");
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setStaffError(errorText(cause));
      });
    return () => controller.abort();
  }, [hasCoaches, organizationId, item.id, item.locationId, attempt]);

  const eligible: CoachRef[] = staff
    ? [
        ...(staff.eligible ?? []),
        ...staff.coaches.filter((coach) => !staff.eligible?.some((one) => one.staffProfileId === coach.staffProfileId)),
      ]
    : [];

  const known = staff ? (reach === "day" ? staff.coaches : staff.titulars).map((coach) => coach.staffProfileId) : [];
  const coaches = chosen ?? known;
  const movesDay = reach === "day" ? when.date !== before.date : when.isoWeekday !== before.isoWeekday;
  const moves = movesDay || when.start !== before.start || when.end !== before.end;
  const swaps = Boolean(staff) && !sameSet(coaches, known);
  const canMove = reach === "week" || tellsFamilies;
  useEffect(() => {
    if (ending) return;
    onLeave.current = busy ? () => undefined : moved ? () => onChanged(moved.text) : error ? onLeaveAndRead : null;
    return () => void (onLeave.current = null);
  });

  const change = async (sessionId: string, body: object) => {
    const text = JSON.stringify({ organizationId, locationId: item.locationId, ...body });
    return clubRequest<{ sessionId: string; recipients: number }>(`/api/v1/owner/sessions/${sessionId}/change`, {
      method: "POST",
      headers: { ...json, "idempotency-key": keyFor(text) },
      body: text,
    });
  };
  const changeSlot = async (next: object | null) => {
    const body = JSON.stringify({
      organizationId,
      slot: { isoWeekday: before.isoWeekday, startsAtLocal: before.start },
      next,
    });
    return clubRequest<SlotChange>(`/api/v1/owner/classes/${item.classTemplateId}/slot`, {
      method: "PUT",
      headers: { ...json, "idempotency-key": keyFor(body) },
      body,
    });
  };
  const told = (recipients: number) =>
    recipients ? ` Se ha avisado a ${recipients} ${recipients === 1 ? "familia" : "familias"}.` : "";

  async function run(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onChanged(await work());
    } catch (cause) {
      setError(errorText(cause));
      // Somebody may have changed who gives it: what is shown is read again.
      setAttempt((value) => value + 1);
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (when.end <= when.start) return setError("La clase tiene que terminar después de empezar.");
    if (!moves && !swaps) return setError("No has cambiado nada.");
    void run(async () => {
      let done = moved;
      if (moves && !done) {
        done = reach === "day" ? await moveDay() : await moveWeek();
        if (swaps) setMoved(done);
      }
      if (!swaps) return done!.text;
      const url = reach === "day" ? `sessions/${done?.sessionId ?? item.id}` : `classes/${item.classTemplateId}`;
      const { warnings } = await clubRequest<Pick<SessionCoachesWriteResult, "warnings">>(
        `/api/v1/owner/${url}/coaches`,
        {
          method: "PUT",
          headers: json,
          body: JSON.stringify({
            organizationId,
            locationId: item.locationId,
            clientRequestId: crypto.randomUUID(),
            staffProfileIds: coaches,
            expectedStaffProfileIds: known,
            ...(reach === "day" ? { reason: null } : {}),
          }),
        }
      );
      const names = eligible.filter((coach) => coaches.includes(coach.staffProfileId)).map(({ name }) => name);
      const who = names.length
        ? `La ${names.length === 1 ? "da" : "dan"} ${listed(names)}.`
        : "Se queda sin nadie asignado.";
      const clash = clashText(warnings);
      return done
        ? `${done.text} ${who}${clash}`
        : `${item.name}, ${reach === "day" ? `el ${dayAndMonth(before.date)}` : "todos sus días"}. ${who}${clash}`;
    });
  }

  async function moveDay() {
    const [startsAt, endsAt] = [when.start, when.end].map((hour) => zonedWallTimeToUtc(when.date, hour, item.timezone));
    const { sessionId, recipients } = await change(item.id, {
      action: "reschedule",
      startsAt: startsAt?.toISOString(),
      endsAt: endsAt?.toISOString(),
      reason: null,
    });
    return {
      sessionId,
      text: `${item.name}, el ${dayAndMonth(when.date)} de ${when.start} a ${when.end}.${told(recipients)}`,
    };
  }

  async function moveWeek() {
    const { firstOn, keptOn } = await changeSlot({
      isoWeekday: when.isoWeekday,
      startsAtLocal: when.start,
      endsAtLocal: when.end,
    });
    return {
      sessionId: item.id,
      text: [
        `${item.name} entrena ${everyWeekday(when.isoWeekday)} de ${when.start} a ${when.end}${firstOn ? `, desde el ${dayAndMonth(firstOn)}` : ""}.`,
        keptOn ? `La del ${dayAndMonth(keptOn)} se queda a su hora de antes.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }

  const remove = () =>
    run(async () => {
      if (reach === "day") {
        const { recipients } = await change(item.id, { action: "cancel", reason: reason.trim() || null });
        return `${item.name} no entrena el ${dayAndMonth(before.date)}.${told(recipients)}`;
      }
      await changeSlot(null);
      return `${item.name} ya no entrena ${everyWeekday(before.isoWeekday)}.`;
    });

  if (ending) {
    return (
      <CloseClass
        item={item}
        organizationId={organizationId}
        now={now}
        onBack={() => {
          setEnding(false);
          requestAnimationFrame(() => first.current?.querySelector<HTMLElement>("button")?.focus());
        }}
        onLeave={onLeave}
        onLeaveAndRead={onLeaveAndRead}
        onClosed={onChanged}
      />
    );
  }

  if (asking) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-club-line pt-4">
        <h3 ref={question} tabIndex={-1} className="text-xl font-bold outline-none">
          {reach === "day"
            ? `¿Cancelar la clase del ${dayAndMonth(before.date)}?`
            : `¿Quitar ${everyWeekday(before.isoWeekday)} del horario?`}
        </h3>
        <p>
          {reach === "day"
            ? "Las familias reciben un aviso. No se puede deshacer."
            : "Las listas ya guardadas no se pierden. Para que vuelva a entrenar ese día tendrás que crear otra clase."}
        </p>
        {reach === "day" ? (
          <label className="grid gap-1.5 font-semibold">
            Motivo, si quieres contarlo
            <input
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              className={fieldClass}
            />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="font-semibold text-club-due">
            {error}
          </p>
        ) : null}
        <p className="flex flex-wrap gap-2">
          <ClubButton tone="danger" disabled={busy} onClick={() => void remove()}>
            {busy
              ? "Guardando…"
              : reach === "day"
                ? "Sí, cancelar la clase"
                : `Sí, quitar ${everyWeekday(before.isoWeekday)}`}
          </ClubButton>
          <ClubButton tone="soft" disabled={busy} onClick={() => ask(false)}>
            No, dejarla
          </ClubButton>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-club-line pt-4">
      <div ref={first} className="grid gap-1.5">
        <h3 className="text-xl font-bold">Cambiar la clase</h3>
        {reaches.length > 1 && !moved ? (
          <Segmented<Reach>
            label="Qué cambias"
            options={[
              { value: "week", label: `Todos ${everyWeekday(before.isoWeekday)}` },
              { value: "day", label: `Solo el ${dayNumber(before.date)}` },
            ]}
            value={reach}
            onChange={(value) => {
              setReach(value);
              // The hours typed stay: only the day belongs to the choice.
              setWhen((all) => ({ ...all, date: before.date, isoWeekday: before.isoWeekday }));
              setChosen(null);
              setError("");
            }}
            className="justify-self-start"
          />
        ) : null}
        <p className="text-club-soft">
          {reach === "week"
            ? `Cambia todas las clases de ${everyWeekday(before.isoWeekday)} que quedan por dar. A las familias no les llega aviso.`
            : tellsFamilies
              ? "Si cambias la hora, las familias reciben un aviso."
              : "Ese día puedes cambiar quién da la clase."}
        </p>
      </div>
      {canMove ? (
        <fieldset disabled={Boolean(moved)} className="contents">
          <div className="grid gap-1.5">
            {reach === "week" ? (
              <>
                <span id={`${id}-day`} className="font-semibold">
                  Día
                </span>
                <DayPicker
                  value={[when.isoWeekday]}
                  onToggle={(day) => setWhen((all) => ({ ...all, isoWeekday: day }))}
                  labelledBy={`${id}-day`}
                />
              </>
            ) : (
              <label className="grid gap-1.5 font-semibold">
                Día
                <input
                  type="date"
                  required
                  value={when.date}
                  onChange={(event) => setWhen((all) => ({ ...all, date: event.target.value }))}
                  className={fieldClass}
                />
              </label>
            )}
          </div>
          <HourFields
            start={when.start}
            end={when.end}
            onChange={(value) => setWhen((all) => ({ ...all, ...value }))}
          />
        </fieldset>
      ) : null}
      {hasCoaches && !staff ? (
        staffError ? (
          <div role="alert" className="grid justify-items-start gap-2">
            <p>No se ha podido leer quién da la clase. {staffError}</p>
            <ClubButton tone="soft" onClick={() => setAttempt((value) => value + 1)}>
              Volver a intentarlo
            </ClubButton>
          </div>
        ) : (
          <p role="status" className="text-club-soft">
            Mirando quién da la clase…
          </p>
        )
      ) : null}
      {hasCoaches && staff ? (
        <div className="grid gap-1.5">
          <span id={`${id}-coach`} className="font-semibold">
            Con quién
          </span>
          <CoachPicker
            coaches={eligible}
            value={coaches}
            onToggle={(coach) => setChosen(toggled(coaches, coach))}
            labelledBy={`${id}-coach`}
          />
          {reach === "week" && item.slots > 1 ? (
            <p className="text-club-soft">
              Vale para todos los días de esta clase, no solo {everyWeekday(before.isoWeekday)}.
            </p>
          ) : null}
        </div>
      ) : null}
      {moved ? null : (reach === "week" ? item.slots > 1 : tellsFamilies) ? (
        <ClubButton tone="soft" className="justify-self-start" onClick={() => ask(true)}>
          {reach === "week" ? `Quitar ${everyWeekday(before.isoWeekday)}` : "Cancelar este día"}
        </ClubButton>
      ) : null}
      {canEnd && reach === "week" && !moved ? (
        <ClubButton tone="soft" className="justify-self-start" onClick={() => setEnding(true)}>
          Cerrar la clase para siempre
        </ClubButton>
      ) : null}
      <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-3 bg-club-bg px-4 pb-4 pt-3 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
        {error ? (
          <p role="alert" className="font-semibold text-club-due">
            {moved ? "La hora ya está cambiada, pero falta quién da la clase. " : ""}
            {error}
          </p>
        ) : null}
        <ClubButton type="submit" disabled={busy} className="justify-self-start">
          {busy
            ? "Guardando…"
            : moved
              ? "Volver a intentarlo"
              : reach === "day"
                ? `Cambiar solo el ${dayNumber(before.date)}`
                : `Cambiar todos ${everyWeekday(before.isoWeekday)}`}
        </ClubButton>
      </div>
    </form>
  );
}
