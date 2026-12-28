"use client";

import { useEffect, useRef, useState } from "react";

import { ClubButton } from "../controls";
import { money } from "../gymnasts/facts";
import { useSend } from "../use-send";
import { type Method, waysToPay } from "./amounts";

/** «¿Te lo ha pagado ya?»: how, and the whole of what is owed at once. On the grey of what it is about. */
export function PaidNow({
  organizationId,
  charge,
  labelledBy,
  onBusy,
  onPaid,
}: {
  organizationId: string;
  charge: { chargeId: string; cents: number; currency: string };
  labelledBy: string;
  onBusy?: (busy: boolean) => void;
  /** «en efectivo». */
  onPaid: (how: string) => void;
}) {
  const [way, setWay] = useState<Method | null>(null);
  const { busy, again, held, error, send } = useSend();
  const ways = waysToPay(charge.currency);
  const how = ways.find(({ value }) => value === way)?.said ?? "";
  // Of what is happening, not of each tap: the second one of a double tap returns at once.
  const tell = useRef(onBusy);
  useEffect(() => {
    tell.current = onBusy;
  });
  useEffect(() => {
    tell.current?.(busy);
    // It goes away with the payment saved: nobody is busy any more.
    return () => tell.current?.(false);
  }, [busy]);
  const pay = () =>
    send(
      {
        url: "/api/v1/owner/billing/manual-payments",
        body: { organizationId, chargeId: charge.chargeId, amountCents: charge.cents, method: way, receivedAt: new Date().toISOString(), expectedOutstandingCents: charge.cents },
        name: "club-payment",
      },
      () => onPaid(how)
    );
  return (
    <>
      <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-1.5">
        {ways.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            disabled={held}
            aria-pressed={way === value}
            onClick={() => setWay(value)}
            className="min-h-[50px] rounded-[14px] bg-club-bg px-2 py-1.5 font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg"
          >
            {label}
          </button>
        ))}
      </div>
      {way ? (
        <>
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
              {again ? " Al repetir no se apunta dos veces." : ""}
            </p>
          ) : null}
          <ClubButton aria-disabled={busy} onClick={() => void pay()}>
            {busy ? "Guardando…" : again ? "Volver a intentarlo" : `Guardar ${money(charge.cents, charge.currency)} ${how}`}
          </ClubButton>
          <p className="text-[15px] text-club-soft">Compruébalo antes: después no se puede corregir.</p>
        </>
      ) : null}
    </>
  );
}
