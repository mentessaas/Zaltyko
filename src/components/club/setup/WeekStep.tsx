"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { joinGroupToClass } from "@/lib/club-ui/join-group";
import { ClubRequestError, clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { SetupGroup } from "@/modules/owner-dashboard/application/club-setup";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { DayPicker, HourFields, toggled } from "../schedule/fields";
import { many } from "./list";
import { SetupActions, SetupFrame } from "./SetupFrame";

interface Plan {
  days: number[];
  start: string;
  end: string;
}

/** A dozen, or the next round number that leaves room for the ones who come later. */
const placesFor = (people: number) => Math.max(12, Math.ceil((people + 3) / 5) * 5);
const EMPTY: Plan = { days: [], start: "17:00", end: "18:30" };

/** When each group trains. One left without days is left for later. */
export function WeekStep({ organizationId, groups }: { organizationId: string; groups: SetupGroup[] }) {
  const router = useRouter();
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ groupId: string; text: string } | null>(null);
  /** The class asked for each group. Until the server refuses it, it is that one and no other. */
  const [asked, setAsked] = useState<Record<string, string>>({});
  /** The classes each group has, and which groups have everybody in them. */
  const [classes, setClasses] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(groups.map(({ groupId, classIds }) => [groupId, classIds]))
  );
  const [ready, setReady] = useState<ReadonlySet<string>>(
    () => new Set(groups.flatMap(({ groupId, classIds, waiting }) => (classIds.length && !waiting ? [groupId] : [])))
  );
  const keys = useRef(new Map<string, string>());
  const query = new URLSearchParams({ organizationId });
  const planOf = (groupId: string) => plans[groupId] ?? EMPTY;
  const wanted = groups.filter(
    ({ groupId }) =>
      !ready.has(groupId) && (classes[groupId]?.length || asked[groupId] || planOf(groupId).days.length > 0)
  );
  const keyFor = (body: string) => {
    if (!keys.current.has(body)) keys.current.set(body, commandKey("club-setup"));
    return keys.current.get(body)!;
  };

  async function createClass({ groupId, name, locationId, memberCount, today }: SetupGroup): Promise<string> {
    const { days, start, end } = planOf(groupId);
    const body =
      asked[groupId] ??
      JSON.stringify({
        organizationId,
        locationId,
        programId: null,
        groupId,
        name,
        capacity: placesFor(memberCount),
        effectiveFrom: today,
        effectiveTo: null,
        schedule: [...days].sort().map((isoWeekday) => ({ isoWeekday, startsAtLocal: start, endsAtLocal: end })),
      });
    setAsked((all) => ({ ...all, [groupId]: body }));
    try {
      const { id } = await clubRequest<{ id: string }>("/api/v1/owner/classes", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": keyFor(body) },
        body,
      });
      setClasses((all) => ({ ...all, [groupId]: [id] }));
      return id;
    } catch (cause) {
      // The server said no: she can change it. With a lost answer it may exist already.
      if (cause instanceof ClubRequestError && cause.answered) {
        setAsked(({ [groupId]: _refused, ...others }) => others);
      }
      throw cause;
    }
  }

  async function save() {
    if (busy) return;
    const wrong = wanted.find(
      ({ groupId }) => !classes[groupId]?.length && !asked[groupId] && planOf(groupId).end <= planOf(groupId).start
    );
    if (wrong) return setError({ groupId: wrong.groupId, text: "Tiene que terminar después de empezar." });
    setBusy(true);
    setError(null);
    let at = "";
    try {
      for (const group of wanted) {
        at = group.groupId;
        const theirs = classes[at]?.length ? classes[at]! : [await createClass(group)];
        for (const classId of theirs) await joinGroupToClass({ organizationId, groupId: at, classId, keyFor });
        setReady((all) => new Set(all).add(group.groupId));
      }
      router.push(`/owner/setup?${query}&paso=listo`);
    } catch (cause) {
      setError({ groupId: at, text: errorText(cause) });
      setBusy(false);
    }
  }

  return (
    <SetupFrame step={2} title="¿Cuándo entrena cada grupo?" wide back={`/owner/setup?${query}&paso=lista`}>
      <p className="mb-2 text-lg leading-snug text-club-soft">
        Marca sus días y la hora. Si algún grupo cambia de hora según el día, lo ajustas después en Horario.
      </p>
      <ul>
        {groups.map((group) => {
          const plan = planOf(group.groupId);
          const hasClass = Boolean(classes[group.groupId]?.length);
          const locked = busy || Boolean(asked[group.groupId]);
          const id = `days-${group.groupId}`;
          const change = (next: Partial<Plan>) => {
            setError(null);
            setPlans((all) => ({ ...all, [group.groupId]: { ...planOf(group.groupId), ...next } }));
          };
          return (
            <li
              key={group.groupId}
              className="grid gap-x-6 gap-y-3 border-t border-club-line py-5 first:border-0 lg:grid-cols-[210px_minmax(0,1fr)_250px] lg:items-end"
            >
              <p id={id} className="flex items-center gap-3 lg:self-center">
                <Leotard look={group.look} className="w-11" />
                <span className="min-w-0">
                  <b className="block break-words text-lg font-semibold leading-tight">{group.name}</b>
                  <span className="text-club-soft">{many(group.memberCount, "gimnasta", "gimnastas")}</span>
                </span>
              </p>
              {hasClass ? (
                <p className="lg:col-span-2 lg:self-center">
                  <b className="font-semibold">Ya tiene su horario.</b>
                  {ready.has(group.groupId)
                    ? ""
                    : " Falta poner a sus gimnastas en la lista: pulsa «Guardar el horario»."}
                </p>
              ) : (
                <fieldset disabled={locked} className="contents">
                  <DayPicker
                    value={plan.days}
                    onToggle={(day) => change({ days: toggled(plan.days, day) })}
                    labelledBy={id}
                  />
                  {/* Its place is kept: on a desktop the days would jump under the pointer. */}
                  <div className={plan.days.length ? undefined : "invisible max-lg:hidden"}>
                    <HourFields start={plan.start} end={plan.end} onChange={change} />
                  </div>
                </fieldset>
              )}
              {error?.groupId === group.groupId ? (
                <p
                  // The bar at the bottom would cover it.
                  ref={(line) => line?.scrollIntoView?.({ block: "center" })}
                  role="alert"
                  className="font-semibold text-club-due lg:col-span-3"
                >
                  {error.text}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <SetupActions>
        <p className="flex flex-wrap gap-2">
          <ClubButton disabled={busy || !wanted.length} onClick={() => void save()}>
            {busy ? "Guardando…" : "Guardar el horario"}
          </ClubButton>
          <ClubButton tone="ghost" disabled={busy} onClick={() => router.push(`/owner?${query}`)}>
            Ahora no
          </ClubButton>
        </p>
      </SetupActions>
    </SetupFrame>
  );
}
