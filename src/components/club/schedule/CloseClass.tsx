"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MutableRefObject } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { ClassClosingPreview, ClassClosingResult } from "@/modules/scheduling/domain/class-closing";
import type { WeekClass } from "@/modules/scheduling/application/club-week";
import { localDateOf, todayIn } from "@/modules/scheduling/domain/calendar";

import { ClubButton } from "../controls";
import { monthName } from "../fees/amounts";
import { fieldClass } from "./fields";
import { dayAndMonth, listed } from "./week";

interface CloseClassProps {
  item: WeekClass;
  organizationId: string;
  now: Date;
  onBack: () => void;
  /** Filled in while closing the dialog is not just closing. */
  onLeave: MutableRefObject<(() => void) | null>;
  onLeaveAndRead: () => void;
  onClosed: (text: string) => void;
}

/** Ends a class for good. What it takes with it is said before, above all who drops out of the invoice. */
export function CloseClass({ item, organizationId, now, onBack, onLeave, onLeaveAndRead, onClosed }: CloseClassProps) {
  const today = todayIn(item.timezone, now);
  const [lastDay, setLastDay] = useState(today);
  const [seen, setSeen] = useState<{ day: string; preview?: ClassClosingPreview; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<{ day: string; value: string } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const url = `/api/v1/owner/classes/${item.classTemplateId}/close`;
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!lastDay) return;
    const controller = new AbortController();
    clubRequest<ClassClosingPreview>(`${url}?${new URLSearchParams({ organizationId, lastDay })}`, {
      signal: controller.signal,
    })
      .then((preview) => setSeen({ day: lastDay, preview }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setSeen({ day: lastDay, error: errorText(cause) });
      });
    return () => controller.abort();
  }, [url, organizationId, lastDay, attempt]);
  useEffect(() => {
    onLeave.current = busy ? () => undefined : error ? onLeaveAndRead : null;
    return () => void (onLeave.current = null);
  });

  const current = seen?.day === lastDay ? seen : null;
  const preview = current?.preview;

  async function close() {
    if (busy || !preview) return;
    if (key.current?.day !== lastDay) key.current = { day: lastDay, value: commandKey("club-class-close") };
    setBusy(true);
    setError("");
    try {
      const done = await clubRequest<ClassClosingResult>(url, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body: JSON.stringify({ organizationId, lastDay }),
      });
      onClosed(
        `${item.name} está cerrada. Su último día ${lastDay === today ? "es hoy" : `fue el ${dayAndMonth(lastDay)}`}.${
          done.gymnasts.length
            ? ` ${done.gymnasts.length === 1 ? "Su gimnasta ya no sale" : `Sus ${done.gymnasts.length} gimnastas ya no salen`} en ella.`
            : ""
        }`
      );
    } catch (cause) {
      setError(errorText(cause));
      if (cause instanceof ClubRequestError && cause.answered) {
        // Refused: what she saw is no longer true.
        key.current = null;
        setAttempt((value) => value + 1);
      }
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-club-line pt-4">
      <h3 ref={title} tabIndex={-1} className="text-xl font-bold outline-none">
        ¿Cerrar {item.name} del todo?
      </h3>
      <p>
        Desaparece del horario {item.slots > 1 ? `con sus ${item.slots} días` : ""} y no se puede volver a abrir. Las
        listas ya guardadas no se pierden.
      </p>
      <label className="grid max-w-[260px] gap-1.5 font-semibold">
        Último día
        <input
          type="date"
          required
          max={today}
          value={lastDay}
          disabled={busy}
          onChange={(event) => {
            setLastDay(event.target.value);
            setError("");
          }}
          className={fieldClass}
        />
      </label>
      {current?.error ? (
        <p role="alert" className="font-semibold text-club-due">
          {current.error}
        </p>
      ) : preview ? (
        <Facts preview={preview} item={item} organizationId={organizationId} />
      ) : lastDay ? (
        <p role="status" className="text-club-soft">
          Mirando a quién le cambia…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        {preview ? (
          <ClubButton tone="danger" disabled={busy} onClick={() => void close()}>
            {busy ? "Cerrando…" : "Sí, cerrar la clase"}
          </ClubButton>
        ) : null}
        <ClubButton tone="soft" disabled={busy} onClick={onBack}>
          No, dejarla
        </ClubButton>
      </p>
    </div>
  );
}

function Facts({
  preview,
  item,
  organizationId,
}: {
  preview: ClassClosingPreview;
  item: WeekClass;
  organizationId: string;
}) {
  const { gymnasts, listsNotTaken, sessionsRemoved, month } = preview;
  const names = (some: typeof gymnasts) => listed(some.map(({ athleteName }) => athleteName));
  const alone = gymnasts.filter(({ leftWithoutClass }) => leftWithoutClass);
  const unpaid = gymnasts.filter(({ invoice }) => invoice === "drops_out");
  /** Still in other classes, but with a fee that does not include them. */
  const waiting = gymnasts.filter(({ invoice }) => invoice === "waits");
  const days = [...new Set(listsNotTaken.map((startsAt) => localDateOf(startsAt, item.timezone)))].map(dayAndMonth);
  const monthly = monthName(`${month}-01`);
  const query = new URLSearchParams({ organizationId, locationId: item.locationId });
  return (
    <div className="grid gap-3">
      {unpaid.length || waiting.length ? (
        <div className="grid justify-items-start gap-2.5 rounded-2xl bg-club-fill p-4">
          {unpaid.length ? (
            <p>
              <b className="block font-semibold text-club-due">
                La cuota de {monthly} todavía no ha salido, y {unpaid.length === 1 ? "se queda" : "se quedan"} fuera
              </b>
              {names(unpaid)}.
            </p>
          ) : null}
          {waiting.length ? (
            <p>
              <b className="block font-semibold text-club-due">
                La cuota de {monthly} no podrá salir hasta que tengan otra
              </b>
              {names(waiting)}. La que pagan no incluye las otras clases donde siguen.
            </p>
          ) : null}
          <p>Para cobrarla, prepárala antes de cerrar la clase.</p>
          <ClubButton asChild tone="soft" className="bg-club-bg">
            <Link href={`/owner/monthly-invoices?${query}`}>Preparar las cuotas de {monthly}</Link>
          </ClubButton>
        </div>
      ) : null}
      {days.length ? (
        <p>
          <b className="block font-semibold text-club-due">
            {days.length === 1 ? "Queda una lista sin pasar" : `Quedan ${days.length} listas sin pasar`}
          </b>
          {days.length === 1 ? "La" : "Las"} del {listed(days)}. Después de cerrarla ya no se{" "}
          {days.length === 1 ? "podrá" : "podrán"} pasar.
        </p>
      ) : null}
      <ul className="grid gap-1.5">
        {gymnasts.length ? (
          <li>
            {gymnasts.length === 1
              ? "1 gimnasta deja de estar en ella."
              : `${gymnasts.length} gimnastas dejan de estar en ella.`}
          </li>
        ) : (
          <li>No hay ninguna gimnasta apuntada.</li>
        )}
        {alone.length ? (
          <li>
            <b className="font-semibold">Se {alone.length === 1 ? "queda" : "quedan"} sin ninguna clase:</b>{" "}
            {names(alone)}.
          </li>
        ) : null}
        {sessionsRemoved ? (
          <li>
            Se {sessionsRemoved === 1 ? "quita 1 clase" : `quitan ${sessionsRemoved} clases`} que{" "}
            {sessionsRemoved === 1 ? "quedaba" : "quedaban"} por dar. A las familias no les llega aviso.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
