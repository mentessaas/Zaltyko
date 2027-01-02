"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { BookingAction, BookingView } from "@/modules/trial-booking/domain/booking";

import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { DayChips, Problem, useTitleAfter } from "./pieces";

/** The page of one booking: how it is, and what the family can do about it. Whoever has its address can press here, so it says nothing of who booked. */
export function BookingPage({ view }: { view: BookingView }) {
  const router = useRouter();
  const [moving, setMoving] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { state, group, name, over } = view;
  useTitleAfter(state);

  async function act(action: BookingAction) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest(`/api/public/trial-bookings/${view.key}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) });
      setMoving(false);
      setLeaving(false);
      setDay(null);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  const ticket = (over_: string, strong: string, under: string) =>
    group ? (
      <div style={groupVars(group.look)} className="club-edge relative isolate overflow-clip rounded-[18px] bg-group p-5 text-club-paper">
        <Cloth look={group.look} />
        <p className="relative">{over_}</p>
        <p className="relative my-1 font-club-display text-[26px] font-bold leading-tight first-letter:uppercase">{strong}</p>
        <p className="relative">{under}</p>
      </div>
    ) : null;
  const cancel = (label: string, sure: string) =>
    leaving ? (
      <div className="grid gap-2">
        <p className="font-semibold">{sure}</p>
        <p className="flex flex-wrap gap-2">
          <ClubButton disabled={busy} onClick={() => act({ action: "cancel" })}>{busy ? "Un momento…" : "Sí"}</ClubButton>
          <ClubButton tone="soft" disabled={busy} onClick={() => setLeaving(false)}>No, déjalo</ClubButton>
        </p>
      </div>
    ) : (
      <ClubButton tone="ghost" onClick={() => setLeaving(true)}>{label}</ClubButton>
    );

  let body: ReactNode;
  if (state === "sent" && !over && group)
    body = view.day ? (
      view.open ? (
        <>
          {ticket(`Clase de prueba de ${name}`, view.day.day, `${group.name}, a las ${view.day.time}${group.place ? `. ${group.place}` : ""}. ${view.price ? `Cuesta ${view.price}, se paga allí` : "Es gratis"}.`)}
          <ClubButton disabled={busy} onClick={() => act({ action: "move", sessionId: view.day!.sessionId })}>{busy ? "Un momento…" : "Confirmar"}</ClubButton>
        </>
      ) : (
        <>
          <p>Ese día se ha llenado antes de que confirmaras.</p>
          {view.others.length ? (
            <div className="grid gap-3 rounded-[18px] bg-club-fill p-4">
              <h2 className="text-xl font-bold">Elige otro día</h2>
              <DayChips label="Otros días" days={view.others} value={day} onPick={setDay} />
              <ClubButton disabled={busy} onClick={() => (day ? act({ action: "move", sessionId: day }) : setError("Elige un día."))}>{busy ? "Un momento…" : "Confirmar"}</ClubButton>
            </div>
          ) : (
            <ClubButton disabled={busy} onClick={() => act({ action: "wait" })}>{busy ? "Un momento…" : "Entrar en la lista de espera"}</ClubButton>
          )}
        </>
      )
    ) : (
      <>
        <p>{name} entra en la lista de espera de {group.name}{group.hours ? `, ${group.hours}` : ""}.</p>
        <ClubButton disabled={busy} onClick={() => act({ action: "wait" })}>{busy ? "Un momento…" : "Confirmar"}</ClubButton>
      </>
    );
  else if ((state === "booked" || state === "asked") && !over && view.day && group)
    body = (
      <>
        {ticket(state === "booked" ? `Clase de prueba de ${name}` : "Has pedido", view.day.day, `${group.name}, a las ${view.day.time}${group.place ? `. ${group.place}` : ""}. ${view.price ? `Cuesta ${view.price}, se paga allí` : "Es gratis"}.`)}
        {state === "asked" ? <p>El club te confirma por correo si puede ser ese día. Espera su respuesta antes de venir.</p> : null}
        {view.bring ? <div><h2 className="mb-1 text-xl font-bold">Qué traer</h2><p>{view.bring}</p></div> : null}
        {moving ? (
          <div className="grid gap-3 rounded-[18px] bg-club-fill p-4">
            <h2 className="text-xl font-bold">¿Qué otro día?</h2>
            <DayChips label="Otros días" days={view.others} value={day} onPick={setDay} />
            <p className="flex flex-wrap gap-2">
              <ClubButton disabled={busy} onClick={() => (day ? act({ action: "move", sessionId: day }) : setError("Elige un día."))}>{busy ? "Un momento…" : "Cambiar el día"}</ClubButton>
              <ClubButton tone="ghost" disabled={busy} onClick={() => setMoving(false)}>Dejarlo como está</ClubButton>
            </p>
          </div>
        ) : (
          <div className="grid gap-2">
            {view.others.length && !leaving ? <ClubButton tone="soft" onClick={() => setMoving(true)}>No puedo ese día</ClubButton> : null}
            {cancel("Ya no queremos probar", "¿Dejamos libre tu sitio?")}
          </div>
        )}
      </>
    );
  else if (state === "offered" && group)
    body = (
      <>
        {ticket("Te la guardamos hasta el", view.until ?? "", `${group.name}${group.hours ? `, ${group.hours}` : ""}${group.place ? `. ${group.place}` : ""}.`)}
        <p>Si no contestas, pasa a la siguiente familia de la lista.</p>
        {leaving ? null : <ClubButton disabled={busy} onClick={() => act({ action: "accept" })}>{busy ? "Un momento…" : "Sí, la quiero"}</ClubButton>}
        {cancel("Ya no la necesito", "¿Se la damos a otra familia?")}
      </>
    );
  else if (state === "waiting" && group)
    body = (
      <>
        <p>En cuanto haya una plaza en {group.name} te escribimos, y te la guardamos {view.hold} horas. No hace falta que llames.</p>
        {cancel("Quitarme de la lista", "¿Te quitamos de la lista?")}
      </>
    );
  else if (state === "accepted")
    body = <><p>El club te escribe para decirte qué día empieza y terminar de apuntarle{group ? ` en ${group.name}` : ""}.</p>{cancel("Al final no", "¿Se la damos a otra familia?")}</>;
  else if (state === "passed")
    body = <><p>No llegó tu respuesta a tiempo. Si todavía la quieres, vuelve a la lista: te ponemos al final.</p><ClubButton disabled={busy} onClick={() => act({ action: "wait" })}>{busy ? "Un momento…" : "Volver a la lista"}</ClubButton></>;
  else if (state === "talk") body = <p>{view.club} tiene tus datos y te escribe para quedar.</p>;
  else if (state === "cancelled") body = <p>Tu sitio queda libre para otra familia. Si cambias de idea, pide otra prueba en el mismo enlace del club.</p>;
  else if (state === "dropped") body = <p>La clase se canceló o el club cerró la petición. Puedes pedir otra prueba en el mismo enlace, o escribir a {view.club}.</p>;
  else body = <p>{view.club} te escribirá para saber si sigue. También puedes escribir tú.</p>;

  return (
    <div className="grid gap-5" aria-busy={busy}>
      {body}
      <Problem>{error}</Problem>
    </div>
  );
}
