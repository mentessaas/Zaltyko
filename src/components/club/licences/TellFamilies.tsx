"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { clubRequest } from "@/lib/club-ui/request";
import type { LicenceBook } from "@/modules/licences/application/licences";
import type { FamilyMessage } from "@/modules/licences/domain/licence";

import { ClubButton } from "../controls";
import { whatsappHref } from "../gymnasts/facts";
import { useSend } from "../use-send";

const API = "/api/v1/owner/licences";

/** What each family will read, and how it reaches them: in the portal, or with a message that the club sends by WhatsApp. */
export function TellFamilies({
  organizationId,
  book,
  messages,
  canTell,
  toldToday,
  onTold,
  onClose,
}: {
  organizationId: string;
  book: LicenceBook;
  messages: FamilyMessage[];
  /** The portal is on: otherwise all of them go by WhatsApp. */
  canTell: boolean;
  toldToday: (message: FamilyMessage) => boolean;
  /** Told now, by hand or by the portal. */
  onTold: (licenceIds: string[], said?: string) => void;
  onClose: () => void;
}) {
  const { busy, again, error, send } = useSend();
  /** The server reached nobody: they have to be told by hand. */
  const [nobody, setNobody] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  const reach = (message: FamilyMessage) => book.reach[message.athleteIds[0]!] ?? { portal: false, phone: null };
  const byPortal = canTell ? messages.filter((message) => reach(message).portal && !toldToday(message)) : [];
  /** Who has not been told today, in whatever way. */
  const left = messages.filter((message) => !toldToday(message)).length;
  const count = (n: number) => (n === 1 ? "1 aviso" : `${n} avisos`);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6">
      <div>
        <h2 ref={title} tabIndex={-1} className="text-[26px] font-bold leading-tight outline-none">
          {left === 1 ? "Un aviso a 1 familia" : `Un aviso a ${left} familias`}
        </h2>
        <p className="mt-1 text-club-soft">Cada una lee solo lo suyo.</p>
      </div>
      <ul className="grid gap-2.5">
        {messages.map((message) => {
          const { portal, phone } = reach(message);
          const href = phone ? whatsappHref(phone, `Hola. ${message.body}`) : null;
          const told = toldToday(message);
          return (
            <li key={message.key} className="grid gap-1.5 rounded-2xl bg-club-fill px-4 py-3.5">
              <b className="break-words font-semibold">{message.payer ?? "Su familia"}</b>
              <p className="break-words text-[15px] leading-snug">{message.body}</p>
              {told ? (
                <p className="text-[15px] font-semibold text-club-soft">Avisada hoy</p>
              ) : canTell && portal ? (
                <p className="text-[15px] text-club-soft">Lo recibe en Zaltyko</p>
              ) : href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    onTold(message.licenceIds);
                    // It is only the note of when: if it is lost, she is told again tomorrow.
                    void clubRequest(API, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId, ids: message.licenceIds, change: { told: true } }) }).catch(() => undefined);
                  }}
                  className="inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4"
                >
                  Enviar por WhatsApp
                </a>
              ) : (
                <Link href={`/owner/athletes?${new URLSearchParams({ organizationId, athleteId: message.athleteIds[0]! })}`} className="inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4">
                  Falta su teléfono: ponerlo en su ficha
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {nobody ? (
        <p role="alert" className="font-semibold text-club-due">
          No le ha llegado a nadie por Zaltyko. Míralo otra vez o díselo tú.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        {byPortal.length ? (
          <ClubButton
            aria-disabled={busy}
            onClick={() =>
              void send<{ told: number; ids: string[] }>({ url: `${API}/tell`, body: { organizationId, year: book.year }, name: "club-licence-tell" }, ({ told, ids }) =>
                ids.length ? onTold(ids, !told ? "Ya estaban avisadas hoy." : told === 1 ? "Aviso enviado a 1 familia." : `Aviso enviado a ${told} familias.`) : setNobody(true)
              )
            }
          >
            {busy ? "Enviando…" : again ? "Volver a intentarlo" : `Enviar ${count(byPortal.length)}`}
          </ClubButton>
        ) : null}
        <ClubButton tone={byPortal.length ? "ghost" : "soft"} disabled={busy} onClick={onClose}>
          Cerrar
        </ClubButton>
      </p>
    </div>
  );
}
