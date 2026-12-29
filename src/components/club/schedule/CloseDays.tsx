"use client";

import { useEffect, useRef, useState, type FormEvent, type MutableRefObject } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import { daysOffSpan, lastDayOff, type DaysOffDone, type DaysOffLook } from "@/modules/family-access/domain/days-off";
import type { DaysOff } from "@/modules/scheduling/domain/days-off-reason";

import { ClubButton, GroupChip } from "../controls";
import { fieldClass } from "./fields";
import { listed } from "./week";

interface CloseDaysProps {
  organizationId: string;
  /** The ones on screen: all of them, or the one she is looking at. */
  sites: Array<{ id: string; name: string }>;
  severalSites: boolean;
  today: string;
  /** What she would have typed: the holidays there are ahead. */
  holidays: DaysOff[];
  onClose: () => void;
  onLeave: MutableRefObject<(() => void) | null>;
  onLeaveAndRead: () => void;
  onDone: (text: string) => void;
}

const API = "/api/v1/owner/days-off";
const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;
const told = (families: number) => (families ? ` ${many(families, "familia recibe", "familias reciben")} el aviso.` : " Ninguna familia tiene cuenta todavía: díselo tú.");

/** Christmas in one go: every class of those days is cancelled, with one notice. */
export function CloseDays({ organizationId, sites, severalSites, today, holidays, onClose, onLeave, onLeaveAndRead, onDone }: CloseDaysProps) {
  const [days, setDays] = useState<DaysOff>({ from: "", to: "", name: "" });
  const [seen, setSeen] = useState<{ range: string; look?: DaysOffLook; error?: string } | null>(null);
  const [closed, setClosed] = useState<DaysOffLook["closed"]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const [doing, setDoing] = useState<"close" | "reopen" | null>(null);
  const busy = doing !== null;
  const [error, setError] = useState("");
  /** The answer was lost: it may be done. */
  const [unsure, setUnsure] = useState(false);
  const keys = useRef(new Map<string, string>());
  const last = lastDayOff(today);
  const locations = sites.map(({ id }) => id).join();
  const ready = Boolean(days.from && days.to && days.from >= today && days.to >= days.from && days.to <= last);
  // Before she says which days, only what is closed already.
  const range = ready ? `${days.from}/${days.to}` : `${today}/${today}`;

  useEffect(() => {
    const controller = new AbortController();
    const [from, to] = range.split("/");
    const timer = window.setTimeout(() => {
      clubRequest<DaysOffLook>(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, locationIds: locations.split(","), action: "look", from, to }),
        signal: controller.signal,
      })
        .then((look) => {
          setSeen({ range, look });
          setClosed(look.closed);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) setSeen({ range, error: errorText(cause) });
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [organizationId, locations, range]);
  useEffect(() => {
    onLeave.current = busy ? () => undefined : unsure ? onLeaveAndRead : null;
    return () => void (onLeave.current = null);
  });

  const look = ready && seen?.range === range ? seen.look : undefined;

  async function send(action: "close" | "reopen", which: DaysOff) {
    if (busy) return;
    const body = JSON.stringify({ organizationId, locationIds: locations.split(","), action, from: which.from, to: which.to, name: which.name.trim() });
    // The same thing asked twice is done once.
    if (!keys.current.has(body)) keys.current.set(body, commandKey("club-days-off"));
    setDoing(action);
    setError("");
    try {
      const done = await clubRequest<DaysOffDone>(API, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": keys.current.get(body)! },
        body,
      });
      const span = daysOffSpan(which);
      onDone(
        action === "close"
          ? `Cerrado ${span}. ${many(done.classes, "clase cancelada", "clases canceladas")}.${told(done.families)}`
          : `Abierto ${span}. ${many(done.classes, "clase vuelve", "clases vuelven")} al horario.${done.stillCancelled ? ` ${many(done.stillCancelled, "sigue cancelada", "siguen canceladas")}, y el aviso lo dice.` : ""}${told(done.families)}`
      );
    } catch (cause) {
      const refused = cause instanceof ClubRequestError && cause.answered;
      if (refused) keys.current.delete(body);
      setUnsure(!refused);
      setError(errorText(cause));
      setDoing(null);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (look?.classes) void send("close", days);
  };
  const change = (next: Partial<DaysOff>) => {
    setDays((now) => ({ ...now, ...next }));
    setError("");
  };
  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-2xl font-bold">Cerrar unos días</h2>
        <p className="mt-1 text-club-soft">
          Se cancelan todas las clases{severalSites ? ` de ${listed(sites.map(({ name }) => name))}` : ""} y se avisa a las familias una sola vez.
        </p>
      </div>
      {holidays.length ? (
        <div role="group" aria-label="Próximas fiestas" className="flex flex-wrap gap-1.5">
          {holidays.map((one) => (
            <GroupChip
              key={`${one.name}${one.from}`}
              name={one.name}
              pressed={one.name === days.name && one.from === days.from && one.to === days.to}
              onClick={() => change(one)}
            />
          ))}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          Primer día sin clase
          <input
            type="date"
            required
            min={today}
            max={last}
            value={days.from}
            disabled={busy}
            onChange={({ target }) => change({ from: target.value, ...(days.to && days.to >= target.value ? {} : { to: target.value }) })}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1.5 font-semibold">
          Último día sin clase
          <input
            type="date"
            required
            min={days.from || today}
            max={last}
            value={days.to}
            disabled={busy}
            onChange={({ target }) => change({ to: target.value })}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="grid gap-1.5 font-semibold">
        Motivo, si quieres decirlo
        <input value={days.name} maxLength={60} disabled={busy} placeholder="Navidad" onChange={({ target }) => change({ name: target.value })} className={fieldClass} />
      </label>
      <p role="status" className="rounded-2xl bg-club-fill px-4 py-3">
        {!ready ? (
          "Di qué días y te enseñamos qué cambia."
        ) : seen?.range === range && seen.error ? (
          <b className="font-semibold text-club-due">{seen.error}</b>
        ) : !look ? (
          "Mirando qué clases hay…"
        ) : look.classes ? (
          <>
            <b className="font-semibold">
              {many(look.classes, "clase se cancela", "clases se cancelan")} {daysOffSpan(days)}.
            </b>
            {told(look.families)}
            {look.families && look.untold
              ? ` ${many(look.untold, "gimnasta no tiene", "gimnastas no tienen")} a nadie con cuenta: avisa tú a su familia.`
              : ""}{" "}
            Las cuotas del mes no cambian.
          </>
        ) : (
          "Esos días no hay ninguna clase."
        )}
      </p>
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy || !look?.classes}>
          {doing === "close" ? "Cerrando…" : "Cerrar y avisar"}
        </ClubButton>
        <ClubButton tone="soft" disabled={busy} onClick={unsure ? onLeaveAndRead : onClose}>
          Volver
        </ClubButton>
      </p>
      {closed.length ? (
        <section aria-labelledby="days-closed" className="border-t border-club-line pt-4">
          <h3 id="days-closed" className="text-lg font-bold">
            Ya cerrados
          </h3>
          <ul className="mt-2 grid gap-3">
            {closed.map((one) => {
              const id = `${one.from}/${one.to}/${one.name}`;
              return (
                <li key={id} className="grid justify-items-start gap-2 sm:flex sm:items-center sm:justify-between">
                  <span>
                    <b className="font-semibold">{one.name || "Sin motivo"}</b>, {daysOffSpan(one)}. {many(one.classes, "clase", "clases")}.
                  </span>
                  <ClubButton tone="soft" disabled={busy} onClick={() => (asking === id ? void send("reopen", one) : setAsking(id))}>
                    {asking !== id ? "Volver a abrir" : doing === "reopen" ? "Abriendo…" : "Sí, abrir y avisar"}
                  </ClubButton>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </form>
  );
}
