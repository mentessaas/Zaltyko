"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import type { ClubRequestError } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { isPaid, type Licence, PAPER_WORDS, PAPERS, PAPERS_OF, type Paper } from "@/modules/licences/domain/licence";

import { ClubButton } from "../controls";
import { PaidNow } from "../fees/PaidNow";
import { money } from "../gymnasts/facts";
import { useSend } from "../use-send";
import type { LicenceGroup } from "./PrepareLicences";

const API = "/api/v1/owner/licences";
const STEPS = [["missing", "Falta"], ["requested", "Pedida"], ["held", "La tiene"]] as const;

/** One licence: what is missing for it, what her family owes and the next step. */
export function LicenceSheet({
  organizationId,
  one,
  currency,
  group,
  readOnly,
  onChanged,
  onStale,
  onClose,
}: {
  organizationId: string;
  one: Licence;
  currency: string;
  group?: LicenceGroup;
  /** The club is over its plan: it can be read, not changed. */
  readOnly: boolean;
  /** `values` null: it is no longer in the register. `close` when there is nothing else to do in it. */
  onChanged: (values: Partial<Licence> | null, said?: string, close?: boolean) => void;
  /** Somebody else changed it: what is on the screen is old. */
  onStale: (say: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [howPaid, setHowPaid] = useState(false);
  const { busy, held, again, error, send } = useSend();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [asking]);

  const stale = (cause: ClubRequestError) => {
    if (cause.problem?.kind === "quote-stale") onStale(cause.message);
  };
  const move = (to: Licence["state"], said: string) =>
    send({ url: API, method: "PATCH", body: { organizationId, ids: [one.id], change: { from: one.state, to } }, name: "club-licence" }, () => onChanged({ state: to, ...(to === "missing" ? {} : { lacks: [] }) }, said, true), stale);
  const papers = (paper: Paper) => {
    const lacks = PAPERS.filter((item) => (item === paper) !== one.lacks.includes(item));
    return send({ url: API, method: "PATCH", body: { organizationId, ids: [one.id], change: { lacks } }, name: "club-licence" }, () => onChanged({ lacks }), stale);
  };
  const drop = () =>
    send<{ debt: "none" | "voided" | "kept" }>(
      { url: API, method: "DELETE", body: { organizationId, id: one.id }, name: "club-licence" },
      ({ debt }) => onChanged(null, `${one.givenName} no la necesita este año.${debt === "kept" ? " Lo que se le cobró por ella se queda en Cobros." : ""}`, true),
      stale
    );

  const trouble = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;
  const card = "grid gap-3 rounded-[20px] bg-club-fill p-4";
  const undo = "inline-flex min-h-11 items-center justify-self-start text-left font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline";

  if (asking)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6">
        <h2 ref={title} tabIndex={-1} className="break-words text-[26px] font-bold leading-tight outline-none">
          ¿Quitar la licencia de {one.givenName}?
        </h2>
        <p>
          {one.chargedCents === null || one.owedCents === null
            ? "Sale de la lista de este año."
            : one.owedCents < one.chargedCents
              ? `Ya ha pagado ${money(one.chargedCents - one.owedCents, currency)}: lo cobrado se queda en Cobros, y devolverlo es cosa del club.`
              : one.shared
                ? `${one.payer ?? "Su familia"} seguirá debiendo ${money(one.owedCents, currency)}: está en el mismo recibo que lo de su hermana, y se quita en Cobros.`
                : `${one.payer ?? "Su familia"} deja de deber ${money(one.owedCents, currency)}.`}
        </p>
        {trouble}
        <p className="flex flex-wrap gap-2">
          <ClubButton tone="danger" aria-disabled={busy} onClick={() => void drop()}>
            {busy ? "Quitando…" : again ? "Volver a intentarlo" : "Sí, quitarla"}
          </ClubButton>
          <ClubButton tone="soft" disabled={busy} onClick={() => (again ? onClose() : setAsking(false))}>
            {again ? "Cerrar" : "No, dejarla"}
          </ClubButton>
        </p>
      </div>
    );

  const record = `/owner/athletes?${new URLSearchParams({ organizationId, athleteId: one.athleteId ?? "" })}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6">
      <div>
        <h2 ref={title} tabIndex={-1} className="break-words text-[26px] font-bold leading-tight outline-none">
          {one.name}
        </h2>
        <p className="text-club-soft">{one.holder === "club" ? "Licencia de club" : one.holder === "coach" ? "Del equipo" : [group?.name, one.kind].filter(Boolean).join(", ")}</p>
      </div>
      <ol aria-label="Cómo va" className="grid grid-cols-3 gap-1">
        {STEPS.map(([state, label], index) => (
          <li
            key={state}
            aria-current={one.state === state ? "step" : undefined}
            className={cn("bg-club-fill px-1.5 py-2.5 text-center font-semibold leading-tight aria-[current]:bg-club-ink aria-[current]:text-club-bg", index === 0 ? "rounded-l-[14px] rounded-r" : index === 2 ? "rounded-l rounded-r-[14px]" : "rounded")}
          >
            {label}
          </li>
        ))}
      </ol>

      {one.state === "missing" && PAPERS_OF[one.holder].length ? (
        <section className={card}>
          <h3 id={`${id}-papers`} className="text-[21px] font-bold">
            ¿Qué le falta?
          </h3>
          <div role="group" aria-labelledby={`${id}-papers`} className="flex flex-wrap gap-1.5">
            {PAPERS_OF[one.holder].map((paper) => (
              <button
                key={paper}
                type="button"
                aria-disabled={busy}
                disabled={again || readOnly}
                aria-pressed={one.lacks.includes(paper)}
                onClick={() => void papers(paper)}
                className="min-h-11 rounded-[14px] bg-club-bg px-3.5 py-1.5 font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                {PAPER_WORDS[paper].label}
              </button>
            ))}
          </div>
          <p className="text-[15px] text-club-soft">Solo se apunta si falta. Los papeles no se guardan en Zaltyko.</p>
        </section>
      ) : null}

      {one.chargedCents !== null || one.familyCents ? (
        <section className={card}>
          <h3 id={`${id}-money`} className="text-[21px] font-bold">
            {isPaid(one) ? `Pagada: ${money(one.chargedCents ?? one.familyCents, currency)}` : one.owedCents === null ? (one.twoHomes ? "Tiene dos familias" : one.payer ? "No está cobrada" : "Falta decir quién paga") : `${one.payer ?? "Su familia"} debe ${money(one.owedCents, currency)}`}
          </h3>
          {isPaid(one) || readOnly ? null : one.owedCents !== null && one.chargeId ? (
            howPaid ? (
              <PaidNow
                organizationId={organizationId}
                charge={{ chargeId: one.chargeId, cents: one.owedCents, currency }}
                labelledBy={`${id}-money`}
                onBusy={setPaying}
                onPaid={(how) => {
                  setHowPaid(false);
                  onChanged({ owedCents: 0 }, `Pago de ${one.payer ?? "su familia"} guardado: ${money(one.owedCents!, currency)} ${how}.`);
                }}
              />
            ) : (
              <ClubButton tone="ghost" className="bg-club-bg" onClick={() => setHowPaid(true)}>
                Ya ha pagado
              </ClubButton>
            )
          ) : one.twoHomes ? (
            <p className="text-club-soft">Desde Zaltyko todavía no se puede cobrar a quien tiene dos familias: arréglalo con ellas y apúntala cuando la pidas.</p>
          ) : (
            <Link href={one.payer ? `/owner/payments?${new URLSearchParams({ organizationId, vista: "cobrar", que: "licence" })}` : record} className="inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4">
              {one.payer ? "Cobrarla en Cobros" : "Decirlo en su ficha"}
            </Link>
          )}
        </section>
      ) : null}

      {trouble}
      <p className="flex flex-wrap gap-2">
        {one.state === "held" || readOnly ? null : (
          <ClubButton
            aria-disabled={busy || paying}
            onClick={() => (paying ? undefined : void (one.state === "missing" ? move("requested", `${one.givenName}: pedida.`) : move("held", `${one.givenName}: ya la tiene.`)))}
          >
            {again ? "Volver a intentarlo" : one.state === "missing" ? "Ya la he pedido" : "Ya la tiene"}
          </ClubButton>
        )}
        <ClubButton tone="ghost" disabled={busy || paying} onClick={onClose}>
          Cerrar
        </ClubButton>
      </p>
      {readOnly ? null : one.state === "missing" ? (
        <button type="button" disabled={held || paying} onClick={() => setAsking(true)} className={undo}>
          No la necesita este año
        </button>
      ) : (
        <button type="button" disabled={held} onClick={() => void (one.state === "held" ? move("requested", `${one.givenName}: pedida otra vez.`) : move("missing", `${one.givenName}: falta otra vez.`))} className={undo}>
          Me he equivocado: {one.state === "held" ? "todavía no ha llegado" : "no está pedida"}
        </button>
      )}
    </div>
  );
}
