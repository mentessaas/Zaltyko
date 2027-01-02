"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { PlaceView } from "@/modules/camps/domain/camp";
import { madeIf } from "@/modules/camps/domain/proposal";

import { ClubButton } from "../controls";
import { Problem, useTitleAfter } from "../trial/pieces";
import { CampFacts } from "./CampPage";

/** One place, for the family that has its link: confirm it, see how it goes or give it up. */
export function PlacePage({ view }: { view: PlaceView }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [reading, startReading] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const { camp, name, state, paid } = view;
  const busy = sending || reading;
  useTitleAfter(state);
  async function act(action: "confirm" | "leave") {
    if (busy) return;
    setSending(true);
    setError("");
    try {
      await clubRequest(`/api/public/camps/${view.key}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      setLeaving(false);
    } catch (cause) {
      setError(errorText(cause));
    }
    setSending(false);
    startReading(() => router.refresh());
  }
  const wait = busy ? "Un momento…" : null;
  const leave = (label: string, ask: string) => camp.closed ? null : leaving ? (
    <div className="grid gap-3 rounded-[18px] bg-club-fill p-4">
      <p className="font-semibold">{ask}</p>
      <p className="flex flex-wrap gap-2">
        <ClubButton disabled={busy} onClick={() => act("leave")}>{wait ?? "Sí"}</ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={() => setLeaving(false)}>No, déjalo</ClubButton>
      </p>
    </div>
  ) : <ClubButton tone="ghost" className="justify-self-start" onClick={() => setLeaving(true)}>{label}</ClubButton>;
  const club = `Escribe a ${camp.club} si tienes dudas.`;

  let body;
  if (camp.status === "cancelled") body = <p>{camp.club} lo ha cancelado: no vengáis esos días.{paid ? " Si ya lo habías pagado, el club te lo devuelve." : ""} {club}</p>;
  else if (state === "out") body = <p>Su sitio queda libre para otra familia. {camp.closed ? club : "Si cambias de idea, puedes apuntarte otra vez en la página del campus."}</p>;
  else if (state === "sent")
    body = camp.closed ? <p>No se confirmó a tiempo. {club}</p> : (
      <>
        <p>{camp.full ? `Ahora no queda sitio: ${name} entra en la lista de espera.` : `Confirma y la plaza es de ${name}.`}</p>
        <ClubButton disabled={busy} onClick={() => act("confirm")}>{wait ?? "Confirmar"}</ClubButton>
        <CampFacts camp={camp} />
        {leave("No lo he pedido yo", "¿Lo quitamos?")}
      </>
    );
  else if (state === "waiting") body = <><p>Si se va alguien, la plaza es de {name} y te escribimos. No hace falta que llames.</p><CampFacts camp={camp} />{leave("Quitar de la lista", `¿Quitamos a ${name} de la lista?`)}</>;
  else
    body = (
      <>
        <p>{camp.status === "going" ? (camp.price ? (paid ? "El club ya tiene apuntado tu pago." : `Son ${camp.price}. Se paga al club, por donde siempre.`) : "Es gratis.") : `${madeIf(camp.minimum)} Te lo decimos el ${camp.decide}${camp.price ? ", y no pagas hasta entonces" : ""}.`}</p>
        <CampFacts camp={camp} />
        <p className="text-club-soft">Si tiene una alergia o toma algo, díselo al club en persona.</p>
        {leave("Al final no puede venir", `¿Dejamos libre la plaza de ${name}?`)}
      </>
    );
  return <div className="grid gap-5" aria-busy={busy}>{body}<Problem>{error}</Problem></div>;
}
