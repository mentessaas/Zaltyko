"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import type { CampSummary } from "@/modules/camps/application/camps";
import { money } from "@/modules/business-week/domain/words";
import { readyCamp, type CampInput } from "@/modules/camps/domain/camp";
import { campDays, type CampProposal } from "@/modules/camps/domain/proposal";
import { CLUB_SPORTS, type ClubSport } from "@/modules/club-rules/domain/rules";
import { plus } from "@/modules/group-season/domain/dates";
import { fullDay, spanText } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { useSend } from "../use-send";
import { CampForm } from "./CampForm";
import { PlanLines, shortHour, SPORT_LOOKS } from "./pieces";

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
  /** She wants something else than what is proposed. */
  const [changing, setChanging] = useState(false);
  const { held, busy, error, send } = useSend();
  const request = useRef(crypto.randomUUID());
  const top = useRef<HTMLHeadingElement>(null);
  const query = new URLSearchParams({ organizationId });
  const show = (next: () => void) => { next(); requestAnimationFrame(() => { top.current?.focus(); scrollTo({ top: 0 }); }); };
  const publish = (camp: CampInput) =>
    send<{ id: string }>({ url: "/api/v1/owner/camps", body: { organizationId, clientRequestId: request.current, camp }, name: "camp" }, ({ id }) => router.push(`/owner/campus/${id}?${query}`));

  const ready = sport && !changing ? readyCamp(sport, proposals[sport], today) : null;
  if (sport)
    return (
      <div className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-6">
        <div className="flex items-center gap-3.5">
          <Leotard look={SPORT_LOOKS[sport]} className="w-12" />
          <div>
            <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-tight outline-none">{proposals[sport].name}</h1>
            <p className="text-club-soft first-letter:uppercase">{words[sport]}. {ready ? "Está listo: puedes publicarlo ya." : "Esto lo propone Zaltyko: cambia lo que quieras."}</p>
          </div>
        </div>
        {ready ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
            <div className="rounded-[18px] bg-club-fill p-4">
              <p className="text-xl font-bold">{spanText(ready.startsOn, ready.endsOn)}, de {shortHour(ready.opensAt)} a {shortHour(ready.closesAt)}</p>
              <p>{money(ready.priceCents, currency)} por gimnasta, de {ready.ageFrom} a {ready.ageTo} años. {ready.places} plazas.</p>
              <p className="mt-2 text-club-soft">Se hace si se apuntan {ready.minimum}. Decides el {fullDay(ready.decideOn)}. {proposals[sport].why}</p>
            </div>
            <section aria-labelledby="camp-week" className="grid gap-3">
              <h2 id="camp-week" className="text-xl font-bold">Cada día</h2>
              <PlanLines lines={campDays(ready.startsOn, ready.endsOn).map((day, index) => ({ when: fullDay(day).split(" de ")[0]!, what: ready.week[index] ?? "" }))} />
            </section>
            {error ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
            <p className="flex flex-wrap gap-2">
              <ClubButton disabled={held && busy} onClick={() => publish(ready)}>{busy ? "Un momento…" : "Publicarlo"}</ClubButton>
              <ClubButton tone="soft" disabled={held} onClick={() => show(() => setChanging(true))}>Cambiar algo antes</ClubButton>
              <ClubButton tone="ghost" disabled={held} onClick={() => show(() => setSport(null))}>Volver</ClubButton>
            </p>
          </div>
        ) : <CampForm sport={sport} proposal={proposals[sport]} currency={currency} today={today} busy={held && busy} error={error} label="Publicarlo" onSave={publish} onCancel={() => show(() => { setChanging(false); if (!changing) setSport(null); })} />}
      </div>
    );
  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-6">
      <div>
        <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-tight outline-none">{choosing ? "¿De qué es el campus?" : "Campus"}</h1>
        {choosing ? <p className="mt-1 text-club-soft">Te damos la semana, el plan de cada día y la página para apuntarse. Nadie paga hasta que es seguro.</p> : null}
      </div>
      {choosing ? (
        <div className="grid gap-3">
          {CLUB_SPORTS.map((one) => (
            <button key={one} type="button" onClick={() => show(() => setSport(one))} className="flex min-h-[72px] w-full items-center gap-3.5 rounded-[18px] bg-club-fill px-3.5 py-3 text-left hover:bg-club-fill-2">
              <Leotard look={SPORT_LOOKS[one]} className="w-10" />
              <span><b className="block text-lg font-semibold first-letter:uppercase">{words[one]}</b><span className="text-club-soft">{proposals[one].name}{proposals[one].startsOn ? `. ${spanText(proposals[one].startsOn!, plus(proposals[one].startsOn!, 4))}` : ""}</span></span>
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
