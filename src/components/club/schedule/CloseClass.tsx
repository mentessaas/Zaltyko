"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";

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
  /** Prepares the monthly fees. Who does not is told to speak to who does. */
  seesMoney: boolean;
  onBack: () => void;
  /** Filled in while closing the dialog is not just closing. */
  onLeave: MutableRefObject<(() => void) | null>;
  onLeaveAndRead: () => void;
  onClosed: (text: string) => void;
}

const refused = (cause: unknown) => cause instanceof ClubRequestError && cause.answered;

/** Ends a class for good. What it takes with it is said before, above all who drops out of the invoice. */
export function CloseClass({
  item,
  organizationId,
  now,
  seesMoney,
  onBack,
  onLeave,
  onLeaveAndRead,
  onClosed,
}: CloseClassProps) {
  const today = todayIn(item.timezone, now);
  const [lastDay, setLastDay] = useState(today);
  const [seen, setSeen] = useState<{
    day: string;
    preview?: ClassClosingPreview;
    error?: string;
    again?: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The answer was lost: it may be closed. */
  const [unsure, setUnsure] = useState(false);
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
        // A day that was refused needs another day; anything else, another try.
        if (!controller.signal.aborted) setSeen({ day: lastDay, error: errorText(cause), again: !refused(cause) });
      });
    return () => controller.abort();
  }, [url, organizationId, lastDay, attempt]);
  useEffect(() => {
    onLeave.current = busy ? () => undefined : error ? onLeaveAndRead : null;
    return () => void (onLeave.current = null);
  });

  const current = seen?.day === lastDay ? seen : null;
  const preview = current?.preview;
  const readAgain = () => {
    setSeen(null);
    setAttempt((value) => value + 1);
  };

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
        `La clase ${item.name} está cerrada. Su último día ${lastDay === today ? "es hoy" : `fue el ${dayAndMonth(lastDay)}`}.${
          done.gymnasts.length
            ? ` ${done.gymnasts.length === 1 ? "Su gimnasta ya no sale" : `Sus ${done.gymnasts.length} gimnastas ya no salen`} en su lista.`
            : ""
        }`
      );
    } catch (cause) {
      setError(errorText(cause));
      setUnsure(!refused(cause));
      if (refused(cause)) {
        // What she saw is no longer true: it cannot be confirmed until it is read again.
        key.current = null;
        readAgain();
      }
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-club-line pt-4">
      <h3 ref={title} tabIndex={-1} className="text-xl font-bold outline-none">
        ¿Cerrar la clase {item.name} para siempre?
      </h3>
      <p>
        Desaparece del horario{item.slots > 1 ? `, con sus ${item.slots} días,` : ""} y no se puede volver a abrir. Los
        grupos siguen igual, con sus gimnastas, y las listas guardadas no se pierden.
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
        <span className="text-[15px] font-normal text-club-soft">Hoy o un día que ya pasó.</span>
      </label>
      {current?.error ? (
        <div role="alert" className="grid justify-items-start gap-2.5">
          <p className="font-semibold text-club-due">{current.error}</p>
          {current.again ? (
            <ClubButton tone="soft" onClick={readAgain}>
              Volver a intentarlo
            </ClubButton>
          ) : null}
        </div>
      ) : preview ? (
        <Facts preview={preview} item={item} organizationId={organizationId} seesMoney={seesMoney} />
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
        <ClubButton tone="soft" disabled={busy} onClick={unsure ? onLeaveAndRead : onBack}>
          No, dejarla
        </ClubButton>
      </p>
    </div>
  );
}

const some = (count: number) => `${count} ${count === 1 ? "gimnasta" : "gimnastas"}`;

function Facts({
  preview,
  item,
  organizationId,
  seesMoney,
}: {
  preview: ClassClosingPreview;
  item: WeekClass;
  organizationId: string;
  seesMoney: boolean;
}) {
  const { gymnasts, listsNotTaken, sessionsRemoved, month } = preview;
  const names = (who: typeof gymnasts) => listed(who.map(({ athleteName }) => athleteName));
  const alone = gymnasts.filter(({ leftWithoutClass }) => leftWithoutClass);
  const unpaid = gymnasts.filter(({ invoice }) => invoice === "drops_out");
  /** Still in other classes, but with a fee that does not include them. */
  const waiting = gymnasts.filter(({ invoice }) => invoice === "waits");
  const days = [...new Set(listsNotTaken.map((startsAt) => localDateOf(startsAt, item.timezone)))].map(dayAndMonth);
  const monthly = monthName(`${month}-01`);
  const [year, number] = month.split("-").map(Number) as [number, number];
  const next = monthName(new Date(Date.UTC(year, number, 1)).toISOString());
  const query = new URLSearchParams({ organizationId, locationId: item.locationId, servicePeriod: month });
  return (
    <div className="grid gap-4">
      {unpaid.length || waiting.length ? (
        <div className="grid justify-items-start gap-3 rounded-2xl bg-club-fill p-4">
          {unpaid.length ? (
            <Loss
              title={`${some(unpaid.length)} ${unpaid.length === 1 ? "se queda" : "se quedan"} sin cuota de ${monthly}`}
            >
              {names(unpaid)}. Todavía no está preparada.
            </Loss>
          ) : null}
          {waiting.length ? (
            <Loss title={`La cuota de ${monthly} de ${some(waiting.length)} se queda parada`}>
              {names(waiting)}. La que {waiting.length === 1 ? "paga" : "pagan"} no incluye sus otras clases: no saldrá
              hasta que le pongas otra{waiting.length === 1 ? "" : " a cada una"}.
            </Loss>
          ) : null}
          {seesMoney ? (
            <>
              <p>Prepárala antes de cerrar la clase y no se pierde.</p>
              <ClubButton asChild>
                <Link href={`/owner/monthly-invoices?${query}`}>Preparar las cuotas de {monthly}</Link>
              </ClubButton>
            </>
          ) : (
            <p>Antes de cerrarla, avisa a quien prepara las cuotas del club.</p>
          )}
        </div>
      ) : null}
      {days.length ? (
        <Loss title={days.length === 1 ? "Queda una lista sin pasar" : `Quedan ${days.length} listas sin pasar`}>
          {days.length === 1 ? "La" : "Las"} del {listed(days)}. Después de cerrar la clase ya no se{" "}
          {days.length === 1 ? "podrá" : "podrán"} pasar.
        </Loss>
      ) : null}
      <ul className="grid gap-1.5">
        <li>
          {gymnasts.length
            ? `${some(gymnasts.length)} ${gymnasts.length === 1 ? "deja" : "dejan"} de salir en su lista.`
            : "No hay ninguna gimnasta apuntada."}
        </li>
        {alone.length ? (
          <li>
            <b className="font-semibold">Sin ninguna clase desde entonces:</b> {names(alone)}.
            {seesMoney
              ? ` Desde ${next} no ${alone.length === 1 ? "tendrá cuota hasta que entre" : "tendrán cuota hasta que entren"} en otra.`
              : ""}
          </li>
        ) : null}
        {seesMoney && gymnasts.some(({ invoice }) => invoice === "issued") ? (
          <li>Las cuotas de {monthly} que ya están preparadas no cambian.</li>
        ) : null}
        {sessionsRemoved ? (
          <li>
            Se {sessionsRemoved === 1 ? "quita 1 clase" : `quitan ${sessionsRemoved} clases`} del horario. A las
            familias no les llega aviso.
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** Something that is lost by closing: what, and then who or when. */
const Loss = ({ title, children }: { title: string; children: ReactNode }) => (
  <p>
    <b className="block font-semibold text-club-due">{title}</b>
    {children}
  </p>
);
