"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type MutableRefObject } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { ClassCoachesWriteResult, CoachRef } from "@/modules/coach-assignment/domain/coach-assignment";
import type { GroupClassProposal } from "@/modules/groups/application/group-class-enrollment-service";
import { MAX_GROUP_CLASS_CONFIRMATION } from "@/modules/groups/domain/group-class-enrollment";
import type { WeekGroup } from "@/modules/scheduling/application/club-week";
import { MAX_CLASS_CAPACITY } from "@/modules/scheduling/domain/class-capacity";

import { ClubButton } from "../controls";
import { GroupPicker } from "../gymnasts/GroupPicker";
import { CoachPicker, DayPicker, fieldClass, HourFields, toggled } from "./fields";
import { clashText } from "./clash";
import { dayAndMonth, everyWeekday, listed } from "./week";

export interface NewClassSlot {
  /** First day the class may be given: the one touched, or today. */
  from: string;
  isoWeekday: number;
  hour: number;
}

interface NewClassProps {
  organizationId: string;
  slot: NewClassSlot;
  today: string;
  groups: WeekGroup[];
  coaches: Record<string, CoachRef[]> | null;
  onClose: () => void;
  /** Filled in while closing is not just closing. */
  onLeave: MutableRefObject<(() => void) | null>;
  onLeaveAndRead: () => void;
  onCreated: (text: string) => void;
}

const HOUR = (hour: number) => `${String(Math.min(hour, 23)).padStart(2, "0")}:00`;
const people = (count: number) => `${count} ${count === 1 ? "gimnasta" : "gimnastas"}`;
const json = { "content-type": "application/json" };

/**
 * A class for a group. Three things happen one after another: the class with
 * its group, who gives it, and who is in it. Each is asked once; when one
 * fails, trying again goes on from there.
 */
export function NewClass({
  organizationId,
  slot,
  today,
  groups,
  coaches,
  onClose,
  onLeave,
  onLeaveAndRead,
  onCreated,
}: NewClassProps) {
  const id = useId();
  const [groupId, setGroupId] = useState<string | null>(groups.length === 1 ? groups[0]!.groupId : null);
  const [days, setDays] = useState<number[]>([slot.isoWeekday]);
  const [hours, setHours] = useState({ start: HOUR(slot.hour), end: HOUR(slot.hour + 1) });
  const [chosen, setChosen] = useState<string[]>([]);
  const [places, setPlaces] = useState<string | null>(null);
  const [enroll, setEnroll] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Who has been asked to join, and whether she needs a fee: a lost answer does not lose the count. */
  const done = useRef<{ classId?: string; coaches?: boolean; people: Map<string, boolean>; clash?: string }>({
    people: new Map(),
  });
  const [tried, setTried] = useState(false);
  const [created, setCreated] = useState(false);
  const keys = useRef(new Map<string, string>());

  const group = groups.find((item) => item.groupId === groupId);
  const staff = group && coaches?.[group.locationId];
  const capacity = places ?? String(Math.max(group?.capacity ?? 12, group?.memberCount ?? 0));
  const text = group
    ? `${group.name} entrena ${listed([...days].sort().map(everyWeekday))} de ${hours.start} a ${hours.end}${
        slot.from === today ? "" : `, desde el ${dayAndMonth(slot.from)}`
      }.`
    : "";
  /** The same request keeps its key however many times it is sent. */
  const keyFor = (body: string) => {
    if (!keys.current.has(body)) keys.current.set(body, commandKey("club-class"));
    return keys.current.get(body)!;
  };

  async function joinEveryone(classId: string): Promise<string> {
    const base = `/api/v1/owner/groups/${group!.groupId}/class-enrollments`;
    const query = new URLSearchParams({ organizationId });
    const { people: joined } = done.current;
    for (let more = true; more;) {
      const proposal = await clubRequest<GroupClassProposal>(`${base}?${query}`);
      const pairs = proposal.enrollments.filter((item) => item.classTemplateId === classId);
      more = proposal.truncated && pairs.length > 0;
      for (const { athleteId, needsFee } of pairs) joined.set(athleteId, needsFee);
      for (let at = 0; at < pairs.length; at += MAX_GROUP_CLASS_CONFIRMATION) {
        const body = JSON.stringify({
          organizationId,
          enrollments: pairs
            .slice(at, at + MAX_GROUP_CLASS_CONFIRMATION)
            .map(({ athleteId, classTemplateId }) => ({ athleteId, classTemplateId })),
        });
        await clubRequest(base, { method: "POST", headers: { ...json, "idempotency-key": keyFor(body) }, body });
      }
    }
    const unpriced = [...joined.values()].filter(Boolean).length;
    return `${joined.size ? ` En su lista: ${people(joined.size)}.` : ""}${
      unpriced ? ` A ${people(unpriced)} hay que poner la cuota de esta clase en Inscripciones.` : ""
    }`;
  }

  const unfinished = `${text} Falta terminar: mira quién la da y quién está en su lista.`;
  useEffect(() => {
    onLeave.current = busy ? () => undefined : created ? () => onCreated(unfinished) : tried ? onLeaveAndRead : null;
    return () => void (onLeave.current = null);
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!group) return setError("Elige qué grupo entrena.");
    if (!days.length) return setError("Elige al menos un día.");
    if (hours.end <= hours.start) return setError("La clase tiene que terminar después de empezar.");
    if (enroll && Number(capacity) < group.memberCount)
      return setError(`En el grupo hay ${people(group.memberCount)}: pon al menos ${group.memberCount} plazas.`);
    setBusy(true);
    setTried(true);
    setError("");
    try {
      if (!done.current.classId) {
        const body = JSON.stringify({
          organizationId,
          locationId: group.locationId,
          programId: null,
          groupId: group.groupId,
          name: group.name.length < 2 ? `Grupo ${group.name}` : group.name.slice(0, 120),
          capacity: Number(capacity),
          effectiveFrom: slot.from,
          effectiveTo: null,
          schedule: [...days]
            .sort()
            .map((isoWeekday) => ({ isoWeekday, startsAtLocal: hours.start, endsAtLocal: hours.end })),
        });
        const { id: classId } = await clubRequest<{ id: string }>("/api/v1/owner/classes", {
          method: "POST",
          headers: { ...json, "idempotency-key": keyFor(body) },
          body,
        });
        done.current.classId = classId;
        setCreated(true);
      }
      const { classId } = done.current;
      if (chosen.length && !done.current.coaches) {
        const { titulars } = await clubRequest<{ titulars: CoachRef[] }>(
          `/api/v1/owner/classes/${classId}/coaches?${new URLSearchParams({ organizationId })}`
        );
        const { warnings } = await clubRequest<ClassCoachesWriteResult>(`/api/v1/owner/classes/${classId}/coaches`, {
          method: "PUT",
          headers: json,
          body: JSON.stringify({
            organizationId,
            clientRequestId: crypto.randomUUID(),
            staffProfileIds: chosen,
            expectedStaffProfileIds: titulars.map(({ staffProfileId }) => staffProfileId),
          }),
        });
        done.current.coaches = true;
        done.current.clash = clashText(warnings);
      }
      const joined = enroll && group.memberCount ? await joinEveryone(classId!) : "";
      onCreated(text + joined + (done.current.clash ?? ""));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!groups.length) {
    return (
      <div className="grid justify-items-start gap-4 p-6">
        <h2 className="text-[28px] font-bold">Primero, un grupo</h2>
        <p className="text-lg">Las clases son de un grupo. Crea el primero y vuelve aquí.</p>
        <p className="flex flex-wrap gap-2">
          <ClubButton asChild>
            <Link href={`/owner/groups?${new URLSearchParams({ organizationId })}`}>Crear un grupo</Link>
          </ClubButton>
          <ClubButton tone="ghost" onClick={onClose}>
            Cancelar
          </ClubButton>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="text-[28px] font-bold">Crear una clase</h2>
      {/* Once it exists, only what is missing can be tried again. */}
      <fieldset disabled={created} className="contents">
        <div className="grid gap-1.5">
          <span id={`${id}-group`} className="font-semibold">
            Qué grupo entrena
          </span>
          <GroupPicker
            groups={groups}
            value={groupId}
            onChange={(value) => {
              setGroupId(value);
              setChosen([]);
              setPlaces(null);
            }}
            labelledBy={`${id}-group`}
          />
        </div>
        <div className="grid gap-1.5">
          <span id={`${id}-days`} className="font-semibold">
            Qué días
          </span>
          <DayPicker value={days} onToggle={(day) => setDays((all) => toggled(all, day))} labelledBy={`${id}-days`} />
        </div>
        <HourFields {...hours} onChange={(value) => setHours((all) => ({ ...all, ...value }))} />
        {staff ? (
          <div className="grid gap-1.5">
            <span id={`${id}-coach`} className="font-semibold">
              Con quién
            </span>
            <CoachPicker
              coaches={staff}
              value={chosen}
              onToggle={(coach) => setChosen((all) => toggled(all, coach))}
              labelledBy={`${id}-coach`}
            />
          </div>
        ) : null}
        <label className="grid gap-1.5 font-semibold">
          Plazas
          <input
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={MAX_CLASS_CAPACITY}
            value={capacity}
            onChange={(event) => setPlaces(event.target.value)}
            className={`${fieldClass} max-w-[120px]`}
          />
        </label>
        {group?.memberCount ? (
          <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-club-fill px-4 py-3">
            <input
              type="checkbox"
              checked={enroll}
              onChange={(event) => setEnroll(event.target.checked)}
              className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
            />
            <span>
              Poner en su lista a {people(group.memberCount)} de {group.name}
            </span>
          </label>
        ) : null}
      </fieldset>
      <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-3 bg-club-bg px-4 pb-4 pt-3 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
        {text && !error ? (
          <p className="text-club-soft">
            {text}
            {enroll && group?.memberCount ? ` Entran sus ${people(group.memberCount)}.` : ""}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="font-semibold text-club-due">
            {created ? "La clase ya está creada, pero falta terminar. " : ""}
            {error}
          </p>
        ) : null}
        <p className="flex flex-wrap gap-2">
          <ClubButton type="submit" disabled={busy}>
            {busy ? "Guardando…" : created ? "Terminar" : "Crear la clase"}
          </ClubButton>
          <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
            {created ? "Dejarlo así" : "Cancelar"}
          </ClubButton>
        </p>
      </div>
    </form>
  );
}
