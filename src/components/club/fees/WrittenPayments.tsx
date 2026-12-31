"use client";

import { useEffect, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { UndonePayment, WrittenPayment } from "@/modules/billing/application/written-payments";

import { ClubButton } from "../controls";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { useSend } from "../use-send";
import { monthName, waysToPay } from "./amounts";

const API = "/api/v1/owner/billing/written-payments";
const whatFor = ({ of }: WrittenPayment) =>
  joinNames([...new Set(of.map(({ athleteName, name, month }) => [name ?? `Cuota de ${monthName(month)}`, athleteName].filter(Boolean).join(", ")))]);

/** What a family has paid and somebody wrote down, with the way to take back a mistake. */
export function WrittenPayments({
  organizationId,
  locationId,
  familyId,
  timezone,
  readOnly,
  onBusy,
  onClose,
  onUndone,
}: {
  organizationId: string;
  locationId: string | null;
  familyId: string;
  /** Of the club: the day it was paid is the day there. */
  timezone: string;
  readOnly: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onUndone: (text: string) => void;
}) {
  const [payments, setPayments] = useState<WrittenPayment[] | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState<string | null>(null);
  const { busy, again, held, error, setError, send } = useSend();
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ organizationId, familyId, ...(locationId ? { locationId } : {}) });
    clubRequest<{ payments: WrittenPayment[] }>(`${API}?${query}`, { signal: controller.signal })
      .then((answer) => setPayments(answer.payments))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setFailed(errorText(cause));
      });
    return () => controller.abort();
  }, [organizationId, locationId, familyId, attempt]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const undo = ({ paymentId, cents, currency }: WrittenPayment) =>
    send<UndonePayment>({ url: API, method: "DELETE", body: { organizationId, paymentId }, name: "club-payment-undo" }, () =>
      onUndone(`Pago de ${money(cents, currency)} quitado. Vuelve a salir como pendiente.`)
    );
  return (
    <div className="mt-3.5 grid gap-3 rounded-2xl bg-club-fill p-4">
      {failed ? (
        <div role="alert" className="grid justify-items-start gap-2.5">
          <p className="font-semibold text-club-due">{failed}</p>
          <ClubButton
            tone="soft"
            className="bg-club-bg"
            onClick={() => {
              setFailed("");
              setAttempt((value) => value + 1);
            }}
          >
            Volver a intentarlo
          </ClubButton>
        </div>
      ) : !payments ? (
        <p role="status" className="text-club-soft">
          Buscando sus pagos…
        </p>
      ) : !payments.length ? (
        <p>No hay ningún pago apuntado a mano.</p>
      ) : (
        <ul aria-label="Pagos apuntados" className="grid gap-3">
          {payments.map((one) => {
            const how = waysToPay(one.currency).find(({ value }) => value === one.method)?.said ?? "";
            return (
              <li key={one.paymentId} className="grid gap-2 border-t border-club-line pt-3 first:border-0 first:pt-0">
                <p>
                  <b className="font-semibold">
                    {money(one.cents, one.currency)} {how}
                  </b>
                  , {longDay(one.receivedAt, timezone)}
                  <span className="block text-[15px] text-club-soft">{whatFor(one)}</span>
                </p>
                {readOnly ? null : asking === one.paymentId ? (
                  <div className="grid gap-2.5">
                    <p>¿Quitar este pago? La familia vuelve a deber {money(one.cents, one.currency)}. No se le manda ningún aviso.</p>
                    {error ? (
                      <p role="alert" className="font-semibold text-club-due">
                        {error}
                      </p>
                    ) : null}
                    <p className="flex flex-wrap gap-2">
                      <ClubButton tone="danger" aria-disabled={busy} onClick={() => void undo(one)}>
                        {busy ? "Quitando…" : again ? "Volver a intentarlo" : "Sí, quitarlo"}
                      </ClubButton>
                      <ClubButton tone="soft" className="bg-club-bg" disabled={held} onClick={() => setAsking(null)}>
                        No, dejarlo
                      </ClubButton>
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={held}
                    aria-label={`Me he equivocado con el pago de ${money(one.cents, one.currency)} del ${longDay(one.receivedAt, timezone)}`}
                    onClick={() => {
                      setError("");
                      setAsking(one.paymentId);
                    }}
                    className="inline-flex min-h-11 items-center justify-self-start font-semibold text-club-soft underline underline-offset-4 hover:text-club-ink disabled:opacity-55"
                  >
                    Me he equivocado
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p>
        <ClubButton tone="ghost" disabled={held} onClick={onClose}>
          Cerrar
        </ClubButton>
      </p>
    </div>
  );
}
