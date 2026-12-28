"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { FamilyPendingFees } from "@/modules/owner-directory/application/pending-fees";
import { zonedWallTimeToUtc } from "@/modules/family-access/domain/family-access-contract";

import { ClubButton, Segmented } from "../controls";
import { money } from "../gymnasts/facts";
import { amountText, askedOf, monthName, parseAmount, splitPayment, type PaymentPart } from "./amounts";

const METHODS = [
  { value: "bank_transfer", label: "Transferencia", said: "por transferencia" },
  { value: "cash", label: "Efectivo", said: "en efectivo" },
  { value: "card_terminal", label: "Tarjeta en el club", said: "con tarjeta" },
  { value: "other", label: "Otro", said: "de otra forma" },
] as const;
/** In Spain it is how most families pay. The ledger keeps it with the other ways that are none of the first three. */
const WITH_BIZUM = METHODS.map((way) => (way.value === "other" ? { ...way, label: "Bizum u otro", said: "por Bizum u otro" } : way));
type Method = (typeof METHODS)[number]["value"];

interface PayFormProps {
  organizationId: string;
  family: FamilyPendingFees;
  today: string;
  timezone: string;
  onCancel: () => void;
  /** What was saved and what is left of what was owed when it began. */
  onPaid: (cents: number, left: number) => void;
  /** Some of it is saved, or somebody else changed it: the list is no longer true. */
  onStale: () => void;
  /** While it saves nothing else may be touched: it would not stop it. */
  onBusy: (busy: boolean) => void;
}

/**
 * One payment of a family over its fees, oldest first. The server records one
 * payment for each fee, so they are sent one by one with a key each: trying
 * again never records one twice.
 */
export function PayForm({ organizationId, family, today, timezone, onCancel, onPaid, onStale, onBusy }: PayFormProps) {
  const id = useId();
  const owed = Number(family.outstandingCents);
  const [text, setText] = useState(() => amountText(askedOf(family)));
  const [method, setMethod] = useState<Method | null>(null);
  const ways = family.currency === "EUR" ? WITH_BIZUM : METHODS;
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** What is being sent. While it stands, the form cannot say another thing. */
  const [plan, setPlan] = useState<Array<PaymentPart & { key: string; done: boolean }> | null>(null);
  const receivedAt = useRef("");
  const owedThen = useRef(0);
  const amount = useRef<HTMLInputElement>(null);
  useEffect(() => {
    amount.current?.focus({ preventScroll: true });
    amount.current?.select();
    amount.current?.form?.scrollIntoView({ block: "nearest" });
  }, []);

  const cents = parseAmount(text, family.currency);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);
  const parts = cents ? splitPayment(Math.min(cents, owed), family.charges) : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!plan) {
      if (!cents) return setError("Escribe cuánto ha pagado.");
      if (cents > owed) return setError(`Debe ${money(owed, family.currency)}: no se puede apuntar más.`);
      if (!method) return setError("Di cómo ha pagado.");
      owedThen.current = owed;
      // Today is now; another day is at noon, which is that day everywhere.
      receivedAt.current = (
        day === today ? new Date() : (zonedWallTimeToUtc(day, "12:00", timezone) ?? new Date())
      ).toISOString();
    }
    const sending = plan ?? parts.map((part) => ({ ...part, key: commandKey("club-payment"), done: false }));
    setBusy(true);
    setError("");
    try {
      for (const part of sending) {
        if (part.done) continue;
        await clubRequest("/api/v1/owner/billing/manual-payments", {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": part.key },
          body: JSON.stringify({
            organizationId,
            chargeId: part.charge.chargeId,
            amountCents: part.cents,
            method,
            receivedAt: receivedAt.current,
            expectedOutstandingCents: Number(part.charge.outstandingCents),
          }),
        });
        part.done = true;
      }
      const saved = sending.reduce((sum, part) => sum + part.cents, 0);
      onPaid(saved, owedThen.current - saved);
    } catch (cause) {
      const saved = sending.reduce((sum, part) => sum + (part.done ? part.cents : 0), 0);
      const unsure = !(cause instanceof ClubRequestError && cause.answered);
      setError(
        [
          saved ? `Se han apuntado ${money(saved, family.currency)}. Falta el resto.` : "",
          errorText(cause),
          unsure ? "Al repetir no se apunta dos veces." : "",
        ]
          .filter(Boolean)
          .join(" ")
      );
      // Refused before anything was saved: it can be corrected. After a lost answer only the same can be repeated.
      setPlan(saved || unsure || plan ? sending : null);
      if (saved || !unsure) onStale();
      setBusy(false);
    }
  }

  const field = "min-h-[50px] w-full min-w-0 max-w-full rounded-[14px] bg-club-bg px-3.5 font-semibold";
  return (
    <form
      onSubmit={submit}
      className="mt-3 grid scroll-mb-[calc(var(--club-tabs-height,0px)+12px)] scroll-mt-3 lg:ml-auto lg:max-w-[520px] grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] bg-club-fill p-4 lg:p-5"
    >
      <fieldset disabled={Boolean(plan) || busy} className="contents">
        <div className="grid grid-cols-2 gap-3">
          <label className="grid min-w-0 gap-1.5 font-semibold">
            Importe
            <span className="relative block">
              <input
                ref={amount}
                inputMode="decimal"
                autoComplete="off"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError("");
                }}
                className={`${field} pr-14`}
              />
              <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-club-soft">
                {family.currency === "EUR" ? "€" : family.currency}
              </span>
            </span>
          </label>
          <label className="grid min-w-0 gap-1.5 font-semibold">
            Cuándo
            <input
              type="date"
              required
              max={today}
              value={day}
              onChange={(event) => setDay(event.target.value)}
              className={field}
            />
          </label>
        </div>
        <Segmented<Method>
          label="Cómo ha pagado"
          options={ways}
          value={method}
          onChange={(value) => {
            setMethod(value);
            setError("");
          }}
          className="grid grid-cols-2 bg-club-bg sm:inline-flex sm:justify-self-start"
        />
      </fieldset>
      <ul aria-label="Qué cuotas paga" className="text-club-soft">
        {(plan ?? parts).map(({ charge, cents: part }) => (
          <li key={charge.chargeId}>
            {[charge.athleteName ?? "Otros gastos", charge.name ?? monthName(charge.servicePeriodStart)].join(", ")}:{" "}
            {money(part, family.currency)}
            {part < Number(charge.outstandingCents)
              ? `, y quedan ${money(Number(charge.outstandingCents) - part, family.currency)}`
              : ""}
          </li>
        ))}
      </ul>
      {error ? (
        <p id={`${id}-error`} role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      {plan ? null : <p className="text-club-soft">Compruébalo antes: después no se puede corregir.</p>}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy
            ? "Guardando…"
            : plan
              ? "Volver a intentarlo"
              : cents && cents <= owed
                ? `Guardar ${money(cents, family.currency)}${method ? ` ${ways.find(({ value }) => value === method)!.said}` : ""}`
                : "Guardar pago"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onCancel}>
          {plan ? "Cerrar" : "Cancelar"}
        </ClubButton>
      </p>
    </form>
  );
}
