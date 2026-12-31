"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import type { CampSummary } from "@/modules/camps/application/camps";
import type { CampInput } from "@/modules/camps/domain/camp";
import type { CampProposal } from "@/modules/camps/domain/proposal";
import { CLUB_SPORTS, type ClubSport } from "@/modules/club-rules/domain/rules";
import { spanText } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { useSend } from "../use-send";
import { CampForm } from "./CampForm";
import { SPORT_LOOKS } from "./pieces";

const stateText = ({ status, count, due, over }: CampSummary) =>
  status === "cancelled" ? "Cancelado"
  : over ? `Vinieron ${count.in}`
  : status === "going" ? `Se hace. Vienen ${count.in}${count.left ? `, quedan ${count.left} plazas` : ""}`
  : due ? `Hoy toca decidir: hay ${count.in} de ${count.missing + count.in}`
  : count.missing ? `Hay ${count.in}. ${count.missing === 1 ? "Falta 1" : `Faltan ${count.missing}`} para que salga`
  : `Hay ${count.in}: ya llega al mínimo`;

/** The camps of the club. With none, the first thing is to choose the sport of the first one. */
export function CampsHome({ organizationId, camps, proposals, currency, today, words }: { organizationId: string; camps: CampSummary[]; proposals: Record<ClubSport, CampProposal>; currency: string; today: string; words: Readonly<Record<ClubSport, string>> }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(!camps.length);
  const [sport, setSport] = useState<ClubSport | null>(null);
  const { held, busy, error, send } = useSend();
  const request = useRef(crypto.randomUUID());
  const top = useRef<HTMLHeadingElement>(null);
  const query = new URLSearchParams({ organizationId });
  const show = (next: () => void) => { next(); requestAnimationFrame(() => { top.current?.focus(); scrollTo({ top: 0 }); }); };
  const publish = (camp: CampInput) =>
    send<{ id: string }>({ url: "/api/v1/owner/camps", body: { organizationId, clientRequestId: request.current, camp }, name: "camp" }, ({ id }) => router.push(`/owner/campus/${id}?${query}`));

  if (sport)
    return (
      <div className="mx-auto grid max-w-[760px] gap-6">
        <div className="flex items-center gap-3.5">
          <Leotard look={SPORT_LOOKS[sport]} className="w-12" />
          <div>
            <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-tight outline-none">{proposals[sport].name}</h1>
            <p className="text-club-soft first-letter:uppercase">{words[sport]}. Esto lo propone Zaltyko: cambia lo que quieras.</p>
          </div>
        </div>
        <CampForm sport={sport} proposal={proposals[sport]} currency={currency} today={today} busy={held && busy} error={error} label="Publicarlo" onSave={publish} onCancel={() => show(() => setSport(null))} />
      </div>
    );
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <div>
        <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-tight outline-none">{choosing ? "¿De qué es el campus?" : "Campus"}</h1>
        {choosing ? <p className="mt-1 text-club-soft">Te damos la semana, el plan de cada día y la página para apuntarse. Nadie paga hasta que es seguro.</p> : null}
      </div>
      {choosing ? (
        <div className="grid gap-3">
          {CLUB_SPORTS.map((one) => (
            <button key={one} type="button" onClick={() => show(() => setSport(one))} className="flex min-h-[72px] w-full items-center gap-3.5 rounded-[18px] bg-club-fill px-3.5 py-3 text-left hover:bg-club-fill-2">
              <Leotard look={SPORT_LOOKS[one]} className="w-10" />
              <span><b className="block text-lg font-semibold first-letter:uppercase">{words[one]}</b><span className="text-club-soft">{proposals[one].name}{proposals[one].startsOn ? `. ${spanText(proposals[one].startsOn!, plusFour(proposals[one].startsOn!))}` : ""}</span></span>
            </button>
          ))}
          {camps.length ? <ClubButton tone="ghost" className="justify-self-start" onClick={() => show(() => setChoosing(false))}>Volver</ClubButton> : null}
        </div>
      ) : (
        <>
          <ul className="grid gap-3">
            {camps.map((camp) => (
              <li key={camp.id}>
                <Link href={`/owner/campus/${camp.id}?${query}`} className="flex min-h-[72px] items-center gap-3.5 rounded-[18px] bg-club-fill px-3.5 py-3 hover:bg-club-fill-2">
                  <Leotard look={SPORT_LOOKS[camp.sport]} className="w-10" />
                  <span className="min-w-0"><b className="block break-words text-lg font-semibold">{camp.name}</b><span className="block text-club-soft">{spanText(camp.startsOn, camp.endsOn)}. {stateText(camp)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
          <ClubButton className="justify-self-start" onClick={() => show(() => setChoosing(true))}>Preparar otro</ClubButton>
        </>
      )}
    </div>
  );
}
const plusFour = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 4 * 86_400_000).toISOString().slice(0, 10);
