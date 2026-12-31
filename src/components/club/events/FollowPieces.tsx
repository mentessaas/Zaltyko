"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { EventPoster } from "@/modules/club-events/domain/club-event";
import {
  askThrough,
  calendarFile,
} from "@/modules/club-events/domain/follow";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { dayText, whenText } from "./words";

/** The white piece of a page dressed in cloth. */
export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-4 p-5 sm:p-7 lg:p-9"
    >
      <h2 id={id} className="text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One way, the easiest of the ones that it wrote: the others are read in its contact. */
function askLink(poster: EventPoster, question: string) {
  const { whatsapp, phone, mail } = askThrough(poster);
  if (whatsapp)
    return {
      href: `https://wa.me/${whatsapp}?text=${encodeURIComponent(question)}`,
      apart: "_blank",
      says: "Pedir información por WhatsApp",
    };
  if (mail)
    return {
      href: `mailto:${mail}?subject=${encodeURIComponent(poster.title)}&body=${encodeURIComponent(question)}`,
      says: "Pedir información por correo",
    };
  return phone
    ? { href: `tel:${phone}`, says: "Llamar para pedir información" }
    : null;
}

/** Asking the organiser, with the contact that it wrote on its poster, and the days in the calendar of the phone. Neither needs an account. */
export function AskAndCalendar({ poster }: { poster: EventPoster }) {
  const question = `Hola. Quería preguntar por «${poster.title}» (${whenText(poster)}): `;
  const ask = askLink(poster, question);
  const file = () => {
    const address = URL.createObjectURL(
      new Blob([calendarFile(poster, new Date())], {
        type: "text/calendar;charset=utf-8",
      })
    );
    const link = document.createElement("a");
    link.href = address;
    link.download = "evento.ics";
    link.click();
    // Safari still reads it after the press.
    setTimeout(() => URL.revokeObjectURL(address), 10_000);
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {ask ? (
          <ClubButton asChild tone="soft" className="max-w-full shrink">
            <a href={ask.href} target={ask.apart} rel="noopener noreferrer">
              {ask.says}
            </a>
          </ClubButton>
        ) : null}
        <ClubButton
          tone="soft"
          className="max-w-full shrink"
          onClick={file}
        >
          Ponerlo en tu calendario
        </ClubButton>
      </div>
      {ask ? null : (
        <p className="text-club-soft">
          {poster.contact
            ? `Para pedir información: ${poster.contact}.`
            : `${poster.organiser} no ha puesto un contacto. Para pedir información, habla con quien te pasó el enlace.`}
        </p>
      )}
    </>
  );
}

/** Whoever runs a club enters it: by the link, or by one that they follow. Nothing here says who else goes. */
export function JoinPiece({
  poster,
  taking,
  account,
  clubs,
  way,
  kept = false,
  onJoined,
}: {
  poster: EventPoster;
  taking: boolean;
  /** Where to sign in; null, she already has. */
  account: string | null;
  clubs: { id: string; name: string }[];
  way: () => { token: string } | { savedId: string } | { openId: string } | null;
  /** From the ones that she follows: the address of this page opens nothing for anybody else. */
  kept?: boolean;
  onJoined: (participationId: string, clubId: string) => void;
}) {
  const [clubId, setClubId] = useState(clubs[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const which = useId();
  const join = async () => {
    const by = way();
    if (busy || !by) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await clubRequest<{ id: string }>(
        "/api/v1/owner/joined-events",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ organizationId: clubId, ...by }),
        }
      );
      onJoined(id, clubId);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  if (!taking) {
    return (
      <Section title="Ya no se puede apuntar nadie">
        <p>
          El plazo terminó el {dayText(poster.closesOn)} o se ha cerrado antes.
          Habla con {poster.organiser}.
        </p>
      </Section>
    );
  }
  if (account) {
    return (
      <Section title="¿Va tu club?">
        <p>
          Entra con tu cuenta y elige gimnastas de tu lista, sin escribir nada
          otra vez.
        </p>
        <div className="flex flex-wrap gap-2">
          <ClubButton asChild>
            <Link href={account} prefetch={false}>
              Entrar
            </Link>
          </ClubButton>
          <ClubButton asChild tone="ghost">
            <Link href="/auth/register" prefetch={false}>
              Mi club no tiene Zaltyko
            </Link>
          </ClubButton>
        </div>
        <p className="text-[15px] text-club-soft">
          Crear el club es gratis. Cuando esté listo, vuelve a abrir este
          enlace.
        </p>
      </Section>
    );
  }
  if (!clubs.length) {
    return (
      <Section title="Lo apunta la dirección">
        <p>
          Con tu cuenta puedes ver el evento. Para que vaya tu club, pasa{" "}
          {kept ? "el enlace que te llegó" : "este enlace"} a quien lo dirige o
          lleva la administración.
        </p>
      </Section>
    );
  }
  return (
    <Section
      title={clubs.length === 1 ? `¿Va ${clubs[0]!.name}?` : "¿Qué club va?"}
    >
      {clubs.length > 1 ? (
        <div className="grid gap-1">
          <label htmlFor={which} className="font-semibold">
            Club
          </label>
          <select
            id={which}
            value={clubId}
            onChange={(changed) => setClubId(changed.target.value)}
            className={fieldClass}
          >
            {clubs.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <p>
        {poster.organiser} verá que vas. Después eliges qué gimnastas y ves lo
        que se manda antes de mandarlo.
      </p>
      <ClubButton
        className="justify-self-start"
        disabled={busy}
        onClick={() => void join()}
      >
        {busy ? "Un momento…" : "Apuntar al club"}
      </ClubButton>
      <p role="alert" className="font-semibold text-club-due empty:hidden">
        {error}
      </p>
    </Section>
  );
}
