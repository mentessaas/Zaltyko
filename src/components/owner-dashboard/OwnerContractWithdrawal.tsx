"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubButton } from "@/components/club/controls";
import type { ContractWithdrawal } from "@/modules/saas-billing/domain/contract-withdrawal";
import { formatEuroCentsExact } from "@/modules/saas-billing/domain/spanish-vat";

const ENDPOINT = "/api/v1/owner/saas/withdrawal";
const SUPPORT = "hola@zaltyko.com";

const zone = { timeZone: "Europe/Madrid" } as const;
const weekday = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", ...zone });
const long = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", ...zone });
const clock = new Intl.DateTimeFormat("es-ES", { timeStyle: "medium", ...zone });

type Loaded = { state: "loading" | "failed" } | { state: "ready"; withdrawal: ContractWithdrawal | null };

async function call(request: Promise<Response>): Promise<{ withdrawal: ContractWithdrawal | null } | { error: string | null }> {
  try {
    const response = await request;
    const body = (await response.json()) as { ok?: boolean; message?: string; data?: { withdrawal?: ContractWithdrawal | null } };
    if (response.ok && body.ok === true && body.data && body.data.withdrawal !== undefined) return { withdrawal: body.data.withdrawal };
    return { error: response.status === 409 && body.message ? body.message : null };
  } catch {
    return { error: null };
  }
}

function Support() {
  return (
    <a href={`mailto:${SUPPORT}`} className="font-semibold underline underline-offset-4">
      {SUPPORT}
    </a>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 border-b border-club-line py-3 last:border-0 sm:grid-cols-[9rem_1fr]">
      <dt className="text-club-soft">{name}</dt>
      <dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * The way out of the contract during its first 14 days: a button that says so
 * and a second one that confirms it (art. 106 bis TRLGDCU). Their words are the
 * ones of the law: do not make them friendlier.
 */
export function OwnerContractWithdrawal({ organizationId, onWithdrawn }: { organizationId: string; onWithdrawn: () => void }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const justDone = useRef(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const result = await call(fetch(`${ENDPOINT}?${new URLSearchParams({ organizationId })}`, { cache: "no-store", signal }));
      if (signal?.aborted) return;
      setLoaded("withdrawal" in result ? { state: "ready", withdrawal: result.withdrawal } : { state: "failed" });
    },
    [organizationId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const withdrawal = loaded.state === "ready" ? loaded.withdrawal : null;
  useEffect(() => {
    if (withdrawal?.status !== "received" || !justDone.current) return;
    justDone.current = false;
    done.current?.focus();
  }, [withdrawal]);

  async function confirm() {
    if (sending) return;
    setSending(true);
    setError(null);
    const result = await call(
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, confirm: true }),
      })
    );
    setSending(false);
    if ("withdrawal" in result && result.withdrawal) {
      justDone.current = true;
      setOpen(false);
      setLoaded({ state: "ready", withdrawal: result.withdrawal });
      onWithdrawn();
      return;
    }
    setError(("error" in result && result.error) || "No hemos podido confirmarlo. Vuelve a pulsar: si ya había llegado, no se repite.");
  }

  if (loaded.state === "failed") {
    return (
      <section className="mt-4 rounded-[18px] border border-club-line bg-club-bg p-5 text-club-ink" role="status">
        <p>
          No hemos podido comprobar si estás en plazo para desistir del contrato. También puedes escribirnos a <Support />.
        </p>
        <ClubButton tone="soft" className="mt-3" onClick={() => void load()}>
          Volver a comprobar
        </ClubButton>
      </section>
    );
  }
  if (!withdrawal) return null;

  if (withdrawal.status === "received") {
    const at = new Date(withdrawal.receivedAt);
    return (
      <section className="mt-4 rounded-[18px] border border-club-line bg-club-bg p-5 text-club-ink sm:p-6">
        <h2 ref={done} tabIndex={-1} className="font-club-display text-2xl font-bold outline-none">
          Hemos recibido tu desistimiento
        </h2>
        <p className="mt-2 max-w-[56ch]">
          Fue el {long.format(at)}, a las {clock.format(at)} (hora de Madrid).{" "}
          {withdrawal.refundCents === null
            ? "Te devolvemos lo que pagaste menos los días usados, en 14 días como máximo desde ese momento."
            : withdrawal.refundCents === 0
              ? "No había nada que devolver."
              : `Te hemos devuelto ${formatEuroCentsExact(withdrawal.refundCents)}. Tu banco puede tardar unos días en enseñarlo.`}
        </p>
        <p className="mt-2 max-w-[56ch] text-club-soft">
          El justificante te llega por correo. Si no lo encuentras, escríbenos a <Support />.
        </p>
      </section>
    );
  }

  const { refund, declarant } = withdrawal;
  return (
    <section className="mt-4 rounded-[18px] border border-club-line bg-club-bg p-5 text-club-ink sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
      <div>
        <h2 className="font-club-display text-2xl font-bold">Puedes echarte atrás hasta el {weekday.format(new Date(withdrawal.deadline))}</h2>
        <p className="mt-2 max-w-[56ch] text-club-soft">
          Tienes 14 días desde que contrataste para dejar el contrato sin explicar por qué. Te devolvemos lo que pagaste menos los días usados.
        </p>
      </div>
      <ClubButton
        tone="soft"
        className="mt-4 w-full sm:mt-0 sm:w-auto"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Desistir del contrato aquí
      </ClubButton>

      <ClubDialog open={open} onClose={() => !sending && setOpen(false)} label="Desistir del contrato">
        <div className="p-5 sm:p-7">
          <h2 className="font-club-display text-2xl font-bold">Desistir del contrato</h2>
          <dl className="mt-3">
            <Fact name="Club">{withdrawal.clubName}</Fact>
            <Fact name="Contrato">
              Plan Club, pagado por {withdrawal.billingInterval === "year" ? "años" : "meses"}, del {long.format(new Date(withdrawal.contractedAt))}
            </Fact>
            <Fact name="Lo comunicas tú">
              {declarant.name ? <span className="block">{declarant.name}</span> : null}
              {declarant.email}
              <span className="block font-normal text-club-soft">El justificante te llega a este correo.</span>
            </Fact>
            <Fact name="Te devolvemos">
              {refund ? formatEuroCentsExact(refund.refundCents) : "Lo que pagaste menos los días usados"}
              <span className="block font-normal text-club-soft">
                {refund
                  ? `Pagaste ${formatEuroCentsExact(refund.paidCents)} y has usado ${refund.usedDays} de ${refund.totalDays} días. `
                  : ""}
                Por el mismo medio con el que pagaste, en 14 días como máximo.
              </span>
            </Fact>
          </dl>
          <p className="mt-4">
            Al confirmar, tu club pasa a Gratis en ese momento y conserva todos sus datos. Si tiene más de 30 gimnastas, lo verás todo, pero no
            podrás cambiar nada.
          </p>
          {error ? (
            <p role="alert" className="mt-4 rounded-[14px] bg-club-fill p-4 font-semibold text-club-due">
              {error} También puedes escribirnos a <Support />.
            </p>
          ) : null}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
            <ClubButton tone="danger" onClick={() => void confirm()} disabled={sending}>
              {sending ? "Confirmando…" : "Confirmar desistimiento"}
            </ClubButton>
            <ClubButton tone="ghost" onClick={() => setOpen(false)} disabled={sending}>
              Volver
            </ClubButton>
          </div>
        </div>
      </ClubDialog>
    </section>
  );
}
