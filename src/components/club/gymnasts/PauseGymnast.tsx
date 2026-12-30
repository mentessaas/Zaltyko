"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { clubRequest, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { InvoiceMonth } from "@/modules/billing/domain/invoice-outlook";
import type { GymnastPausePreview, PauseWay } from "@/modules/groups/domain/gymnast-pause";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

import { ClubButton } from "../controls";
import { monthName } from "../fees/amounts";
import { useSend } from "../use-send";
import { joinNames, longDay, money } from "./facts";

/** Some weeks without coming, or back again: she sees what happens and then says yes. */
export function PauseGymnast({
  organizationId,
  record,
  onBusy,
  onChanged,
}: {
  organizationId: string;
  record: AthleteRecord;
  onBusy: (busy: boolean) => void;
  onChanged: () => void;
}) {
  const { athleteId, givenName } = record.athlete;
  const open = [...record.groups, ...record.classes];
  const paused = open.filter(({ status }) => status === "paused");
  const going = open.filter(({ status }) => status === "active");
  const ways: PauseWay[] = [...(paused.length ? ["back" as const] : []), ...(going.length ? ["pause" as const] : [])];
  const [preview, setPreview] = useState<GymnastPausePreview | null>(null);
  const [looking, setLooking] = useState(false);
  const [said, setSaid] = useState("");
  const { busy, again, held, error, setError, send } = useSend();
  const title = useRef<HTMLParagraphElement>(null);
  const openers = useRef<HTMLDivElement>(null);
  const asked = useRef<PauseWay>("pause");
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (preview) title.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (said) answer.current?.focus({ preventScroll: true });
  }, [said]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const status = (
    <p ref={answer} role="status" tabIndex={-1} className="rounded-2xl bg-club-fill px-4 py-3 outline-none empty:hidden">
      {said}
    </p>
  );
  const problem = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;
  if (!preview && !ways.length) return said ? status : null;

  const url = `/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/pause`;
  async function look(to: PauseWay) {
    if (looking) return;
    asked.current = to;
    setLooking(true);
    setError("");
    setSaid("");
    try {
      setPreview(await clubRequest<GymnastPausePreview>(`${url}?${new URLSearchParams({ organizationId, to })}`));
    } catch (cause) {
      setError(errorText(cause));
    }
    setLooking(false);
  }

  if (!preview) {
    return (
      <div ref={openers} className="grid justify-items-start gap-2.5">
        {status}
        {paused.length && !said ? (
          <p>{going.length ? `En pausa en ${joinNames([...new Set(paused.map(({ name }) => name))])}.` : `${givenName} está en pausa: guarda su sitio y no sale en las listas.`}</p>
        ) : null}
        {problem}
        {ways.map((to) => (
          <ClubButton key={to} data-way={to} tone="soft" aria-disabled={looking} onClick={() => void look(to)}>
            {looking && asked.current === to ? "Mirando…" : to === "back" ? "Vuelve a entrenar" : "No viene unas semanas"}
          </ClubButton>
        ))}
      </div>
    );
  }
  const currency = record.classes.find(({ fee }) => fee)?.fee?.currency;
  const names = joinNames([...new Set([...preview.groups, ...preview.classes])]);
  const over = [...new Set(preview.over ?? [])];
  const pausing = preview.to === "pause";
  return (
    <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
      <p ref={title} tabIndex={-1} className="font-semibold outline-none">
        {pausing ? `¿${givenName} deja de venir unas semanas?` : `¿${givenName} vuelve hoy?`}
      </p>
      <ul className="grid list-disc gap-1.5 pl-5">
        {pausing ? (
          <li>Desde hoy no sale en las listas de {names}. Se le guarda el sitio.</li>
        ) : names ? (
          <li>Desde hoy vuelve a {names}.</li>
        ) : (
          <li>Lo que tenía ya ha terminado. Después, ponla en un grupo.</li>
        )}
        {(preview.stays ?? []).map(({ name, startsOn }, at) => (
          <li key={at} className="font-semibold">
            {name} no se pausa: {startsOn ? `empieza el ${longDay(`${startsOn}T12:00:00Z`)}` : "está de prueba"}.
          </li>
        ))}
        {names && over.length ? <li>{joinNames(over)} ya {over.length > 1 ? "han terminado y salen" : "ha terminado y sale"} de su ficha.</li> : null}
        {(preview.invoices ?? []).flatMap(({ locationId, months }) =>
          months.map((month, at) => (
            <Fee key={`${locationId}:${month.month}`} month={month} now={at === 0} pausing={pausing} currency={currency} href={`/owner/monthly-invoices?${new URLSearchParams({ organizationId, locationId, servicePeriod: month.month })}`} />
          ))
        )}
        {pausing ? <li>Cuando vuelva, púlsalo aquí mismo.</li> : null}
        <li>A la familia no le llega ningún aviso.</li>
      </ul>
      {problem}
      <p className="flex flex-wrap gap-2">
        <ClubButton
          aria-disabled={busy}
          onClick={() =>
            void send(
              { url, body: { organizationId, to: preview.to }, name: "club-gymnast-pause" },
              () => {
                setPreview(null);
                setSaid(pausing ? `${givenName} está en pausa.` : `${givenName} ha vuelto.`);
                window.dispatchEvent(new Event(GYMNASTS_CHANGED));
                onChanged();
              },
              // It is no longer as it was when it was looked at.
              () => {
                setPreview(null);
                onChanged();
              }
            )
          }
        >
          {busy ? "Un momento…" : again ? "Volver a intentarlo" : pausing ? "Sí, en pausa" : "Sí, vuelve"}
        </ClubButton>
        <ClubButton
          tone="soft"
          disabled={held}
          onClick={() => {
            setPreview(null);
            setError("");
            requestAnimationFrame(() => openers.current?.querySelector<HTMLElement>(`[data-way=${asked.current}]`)?.focus());
          }}
        >
          Cancelar
        </ClubButton>
      </p>
    </div>
  );
}

/** What it means for one month. Nothing is said of one that does not change and is still to be prepared. */
function Fee({ month: { month, before, after }, now, pausing, currency, href }: { month: InvoiceMonth; now: boolean; pausing: boolean; currency?: string; href: string }) {
  const name = monthName(`${month}-01`);
  if (after.state === "issued") return <li>La cuota de {name} ya está preparada y no cambia.</li>;
  if (after.state === "waits" && before.state !== "waits") {
    return <li className="font-semibold">La cuota de {name} no podrá salir hasta que la revises en Cobros.</li>;
  }
  if (pausing) {
    if (after.state !== "not_on_it" || before.state === "not_on_it") return null;
    return (
      <li>
        No se le prepara la cuota de {name}
        {now ? (
          <>
            . Si quieres cobrarla,{" "}
            <Link href={href} className="font-semibold underline underline-offset-4">
              prepárala antes
            </Link>
            .
          </>
        ) : (
          " si sigue en pausa."
        )}
      </li>
    );
  }
  if (after.state === "not_on_it") {
    return (
      <li>
        No entra en la cuota de {name}.{" "}
        <Link href={href} className="font-semibold underline underline-offset-4">
          Míralo en Cobros
        </Link>
        .
      </li>
    );
  }
  return after.state === "goes_out" && after.amountCents !== null ? (
    <li>
      Su cuota de {name} sale entera{currency ? `, ${money(after.amountCents, currency)}` : ""}.
    </li>
  ) : null;
}
