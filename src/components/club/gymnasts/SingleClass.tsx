"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { useSend } from "../use-send";
import { money } from "./facts";

type HerClass = AthleteRecord["classes"][number];

const panel = "grid grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]";
const todayAt = (timeZone: string | undefined) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

interface Shared {
  organizationId: string;
  /** The clock of each site. */
  timezones: Record<string, string>;
  onBusy: (busy: boolean) => void;
  onChanged: () => void;
}

function useBusy(held: boolean, onBusy: (busy: boolean) => void) {
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);
}

/** One class of hers: the day she starts for real, or leaving only that one. */
export function OneClass({ item, girl, canLeave = true, organizationId, timezones, onBusy, onChanged }: Shared & { item: HerClass; girl: string; /** Not when it is the only one of her group: that is leaving the group. */ canLeave?: boolean }) {
  const [asking, setAsking] = useState(false);
  const { busy, again, held, error, setError, send } = useSend();
  const title = useRef<HTMLParagraphElement>(null);
  useBusy(held, onBusy);
  useEffect(() => {
    if (asking) title.current?.focus();
  }, [asking]);
  const { version } = item;
  // A coach has none: she changes nothing here.
  if (!version) return null;

  const today = todayAt(timezones[item.locationId]);
  const reserved = item.status === "pending";
  const started = item.startsOn <= today;
  // A place that was only kept is used or given back on its own day; the rest changes today.
  const effectiveOn = reserved || !started ? item.startsOn : today;
  const change = (toStatus: "active" | "cancelled") =>
    void send(
      {
        url: `/api/v1/owner/enrollments/${item.enrollmentId}`,
        method: "PATCH",
        body: { organizationId, expectedVersion: version, toStatus, effectiveOn },
        name: "club-one-class",
      },
      () => {
        setAsking(false);
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
        onChanged();
      },
      // Somebody changed it meanwhile.
      () => onChanged()
    );
  const problem = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (asking) {
    return (
      <div className={`${panel} mt-2`}>
        <p ref={title} tabIndex={-1} className="font-semibold outline-none">
          ¿{girl} deja {item.name}?
        </p>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>Solo esta clase. Lo demás sigue igual.</li>
          <li>Ya no sale en su lista, y su sitio queda libre.</li>
          <li>Lo que ya se debe se sigue debiendo.</li>
        </ul>
        {problem}
        <p className="flex flex-wrap gap-2">
          <ClubButton tone="danger" disabled={busy} onClick={() => change("cancelled")}>
            {busy ? "Guardando…" : again ? "Volver a intentarlo" : "Sí, la deja"}
          </ClubButton>
          <ClubButton tone="ghost" disabled={held} onClick={() => setAsking(false)}>
            Cancelar
          </ClubButton>
        </p>
      </div>
    );
  }
  const starts = reserved || (item.status === "trial" && started);
  const leaves = canLeave && (reserved || started);
  if (!starts && !leaves) return null;
  return (
    <>
      <span className="flex flex-wrap gap-1">
        {starts ? (
          <ClubButton tone="soft" disabled={busy} aria-label={`Empieza en ${item.name}`} onClick={() => change("active")}>
            {busy ? "Guardando…" : again ? "Volver a intentarlo" : reserved ? "Empieza" : "Se queda"}
          </ClubButton>
        ) : null}
        {leaves ? (
          <ClubButton
            tone="ghost"
            className={starts ? "font-medium text-club-soft" : "px-0 font-medium text-club-soft"}
            disabled={held}
            aria-label={`Deja ${item.name}`}
            onClick={() => {
              setError("");
              setAsking(true);
            }}
          >
            Deja esta clase
          </ClubButton>
        ) : null}
      </span>
      {problem}
    </>
  );
}

interface Options {
  classTemplates: Array<{ id: string; name: string; effectiveFrom: string; effectiveTo: string | null }>;
  /** Whoever does not see money gets them without the amount. */
  items: Array<{ id: string; name: string; amountCents?: number; currency?: string }>;
}

/** A class of its own, without its group: another afternoon, or the one of somebody who does not compete. */
export function JoinClass({ record, organizationId, timezones, onBusy, onChanged }: Shared & { record: AthleteRecord }) {
  const { athleteId, givenName } = record.athlete;
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Options | null>(null);
  const [classId, setClassId] = useState("");
  const [planId, setPlanId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [said, setSaid] = useState("");
  /** Her place is kept: what is left is to start. */
  const [kept, setKept] = useState<{ id: string; version: number; startsOn: string } | null>(null);
  const { busy, again, held, error, setError, send } = useSend();
  useBusy(held || kept !== null, onBusy);

  // Only where she already trains: her first group is another request.
  const sites = [...new Set([...record.groups, ...record.classes].map(({ locationId }) => locationId))];
  const [site = sites[0], setSite] = useState<string>();
  const mine = new Set(record.classes.map(({ classTemplateId }) => classTemplateId));
  const free = options?.classTemplates.filter(({ id }) => !mine.has(id)) ?? [];
  const chosen = free.find(({ id }) => id === classId);

  useEffect(() => {
    if (!open || !site) return;
    const controller = new AbortController();
    setOptions(null);
    clubRequest<Options>(`/api/v1/owner/price-plans/options?${new URLSearchParams({ organizationId, locationId: site })}`, { signal: controller.signal })
      .then(setOptions)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      });
    return () => controller.abort();
  }, [open, site, organizationId, setError]);

  const start = (place: NonNullable<typeof kept>) =>
    void send(
      {
        url: `/api/v1/owner/enrollments/${place.id}`,
        method: "PATCH",
        body: { organizationId, expectedVersion: place.version, toStatus: "active", effectiveOn: place.startsOn },
        name: "club-one-class",
      },
      () => {
        setKept(null);
        setOpen(false);
        setSaid(`${givenName} ya está en ${chosen?.name ?? "la clase"}.${planId ? "" : " Falta ponerle la cuota de esa clase, si la tiene."}`);
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
        onChanged();
      },
      () => {
        // Her place is there all the same: the button to start is next to the class.
        setKept(null);
        setOpen(false);
        onChanged();
      }
    );
  // The place first and, with its answer, starting: two requests of the same button.
  useEffect(() => {
    if (kept && !held) start(kept);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kept, held]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (kept) return start(kept);
    void send<{ id: string; version: number; startsOn: string }>(
      {
        url: "/api/v1/owner/enrollments",
        body: { organizationId, locationId: site, athleteId, classTemplateId: classId, startsOn, pricePlanId: planId || null },
        name: "club-one-class",
      },
      setKept
    );
  }

  if (!site) return null;
  return (
    <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2.5">
      <p role="status" className="rounded-2xl bg-club-fill px-4 py-3 empty:hidden">
        {said}
      </p>
      {open ? (
        <form onSubmit={submit} className={`${panel} w-full`}>
          <p className="font-semibold">Una clase suelta, sin su grupo</p>
          {sites.length > 1 ? (
            <label className="grid gap-1.5 font-semibold">
              Sede
              <select value={site} disabled={held || kept !== null} onChange={(event) => setSite(event.target.value)} className={fieldClass}>
                {[...record.groups, ...record.classes]
                  .filter(({ locationId }, at, all) => all.findIndex((other) => other.locationId === locationId) === at)
                  .map(({ locationId, name }) => (
                    <option key={locationId} value={locationId}>
                      La de {name}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}
          {!options ? (
            error ? null : <p role="status" className="text-club-soft">Un momento…</p>
          ) : !free.length ? (
            <p>Ya está en todas las clases.</p>
          ) : (
            <fieldset disabled={held || kept !== null} className="grid min-w-0 gap-3">
              <label className="grid gap-1.5 font-semibold">
                Qué clase
                <select
                  required
                  value={classId}
                  onChange={(event) => {
                    const next = free.find(({ id }) => id === event.target.value);
                    setClassId(event.target.value);
                    const today = todayAt(timezones[site]);
                    setStartsOn(next && next.effectiveFrom > today ? next.effectiveFrom : today);
                  }}
                  className={fieldClass}
                >
                  <option value="">Elige una</option>
                  {free.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {chosen ? (
                <>
                  <label className="grid gap-1.5 font-semibold">
                    Desde qué día
                    <input
                      required
                      type="date"
                      min={chosen.effectiveFrom}
                      max={chosen.effectiveTo ?? undefined}
                      value={startsOn}
                      onChange={(event) => setStartsOn(event.target.value)}
                      className={fieldClass}
                    />
                  </label>
                  {options.items.length ? (
                    <label className="grid gap-1.5 font-semibold">
                      Su cuota por esta clase
                      <select value={planId} onChange={(event) => setPlanId(event.target.value)} className={fieldClass}>
                        <option value="">Ponerla después</option>
                        {options.items.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.name}
                            {plan.amountCents !== undefined && plan.currency ? `, ${money(plan.amountCents, plan.currency)} al mes` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </>
              ) : null}
            </fieldset>
          )}
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
            </p>
          ) : null}
          <p className="flex flex-wrap gap-2">
            {free.length ? (
              <ClubButton type="submit" disabled={busy || !chosen}>
                {busy || (kept && !again) ? "Guardando…" : again ? "Volver a intentarlo" : "Apuntarla"}
              </ClubButton>
            ) : null}
            <ClubButton tone="ghost" disabled={held || kept !== null} onClick={() => setOpen(false)}>
              Cancelar
            </ClubButton>
          </p>
        </form>
      ) : (
        <ClubButton
          tone="ghost"
          className="px-0 font-medium text-club-soft"
          onClick={() => {
            setSaid("");
            setError("");
            setClassId("");
            setPlanId("");
            setOpen(true);
          }}
        >
          Apuntar a una clase suelta
        </ClubButton>
      )}
    </div>
  );
}
