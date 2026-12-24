"use client";

import { useEffect, useRef, useState } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { TeamPerson } from "@/modules/owner-dashboard/application/club-home";
import type { TeamMemberAccess, TeamMemberAccessResult } from "@/modules/staff/domain/team-access-contract";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";

interface MemberAccessProps {
  organizationId: string;
  person: TeamPerson;
  readOnly: boolean;
  onClose: () => void;
  onSaved: (text: string) => void;
  onFailed: () => void;
}

const days = (count: number) => (count === 1 ? "1 clase" : `${count} clases`);

/** "Base 3, Mini, Alevín y 4 más". */
const some = (names: string[]) =>
  joinNames(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} más`] : names);

/** "Deja de salir en Base 3 y Mini: son 9 clases por venir. 7 se quedan sin nadie que las dé." */
function classesText({ classes, sessions, uncovered }: TeamMemberAccess): string {
  if (!classes.length && !sessions) return "No tiene clases por venir.";
  const off = `Deja de salir en ${some(classes)}`;
  if (!sessions) return `${off}.`;
  const alone =
    uncovered === 0
      ? "Todas las da también otra persona."
      : uncovered === sessions
        ? `${sessions === 1 ? "Se queda" : "Se quedan"} sin nadie: elige después quién las da en Horario.`
        : `${uncovered} ${uncovered === 1 ? "se queda" : "se quedan"} sin nadie: elige después quién las da en Horario.`;
  return `${off}: ${sessions === 1 ? "es" : "son"} ${days(sessions)} por venir. ${alone}`;
}

/** What changes, read when it opens, and one button. Both ways: taking the access away and giving it back. */
export function MemberAccess({ organizationId, person, readOnly, onClose, onSaved, onFailed }: MemberAccessProps) {
  const taking = person.accessChange === "take";
  const name = person.name || "esta persona";
  const [facts, setFacts] = useState<TeamMemberAccess | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const key = useRef(commandKey("club-access"));
  const url = `/api/v1/owner/staff/members/${person.key}/access`;
  const query = `?${new URLSearchParams({ organizationId })}`;

  useEffect(() => {
    const controller = new AbortController();
    clubRequest<TeamMemberAccess>(`${url}${query}`, { signal: controller.signal })
      .then((seen) => {
        setFacts(seen);
        setBusy(false);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setFacts(null);
        setError(errorText(cause));
        setBusy(false);
      });
    return () => controller.abort();
  }, [url, query, attempt]);
  const readAgain = () => {
    setBusy(true);
    setAttempt((value) => value + 1);
  };

  async function confirm() {
    if (busy || !facts) return;
    setBusy(true);
    setError("");
    try {
      const headers = { "idempotency-key": key.current, "if-match": facts.version };
      const { uncovered } = taking
        ? await clubRequest<TeamMemberAccessResult>(`${url}${query}`, { method: "DELETE", headers })
        : await clubRequest<TeamMemberAccessResult>(url, {
            method: "POST",
            headers: { ...headers, "content-type": "application/json" },
            body: JSON.stringify({ organizationId }),
          });
      if (!taking) {
        onSaved(`${name} ya puede entrar otra vez.${facts.role === "coach" ? " Elige sus clases en Horario." : ""}`);
      } else if (!uncovered) {
        onSaved(`${name} ya no puede entrar.`);
      } else {
        onSaved(
          `${name} ya no puede entrar. ${days(uncovered)} ${uncovered === 1 ? "se ha" : "se han"} quedado sin nadie: elige quién las da en Horario.`
        );
      }
    } catch (cause) {
      setError(errorText(cause));
      onFailed();
      // No answer: it may be done, and the same key says so.
      if (!(cause instanceof ClubRequestError && cause.answered)) return setBusy(false);
      // Refused: something has changed, so it is read again before asking for anything else.
      key.current = commandKey("club-access");
      readAgain();
    }
  }

  // Somebody else may have done it meanwhile: there is nothing left to confirm.
  const ready = facts?.status === (taking ? "active" : "suspended");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="break-words text-[28px] font-bold">
        {taking ? "Quitar" : "Devolver"} el acceso a {name}
      </h2>
      {facts && ready ? (
        taking ? (
          <>
            <p>Dejará de poder entrar en el club ahora mismo, también en el móvil. Lo que ha apuntado se queda.</p>
            {facts.role === "coach" || facts.sessions ? <p>{classesText(facts)}</p> : null}
            {facts.invitations ? (
              <p>
                {facts.invitations === 1
                  ? "El enlace que ha mandado para invitar a alguien deja de valer: podrás dar otro desde aquí."
                  : `Los ${facts.invitations} enlaces que ha mandado para invitar a alguien dejan de valer: podrás dar otros desde aquí.`}
              </p>
            ) : null}
            <p className="text-club-soft">
              {readOnly
                ? "El club está en solo lectura: hasta que cambies de plan no se lo podrás devolver."
                : "Se lo puedes devolver cuando quieras."}
            </p>
          </>
        ) : (
          <>
            <p>Podrá entrar otra vez con la cuenta que ya tenía, para hacer lo mismo que antes.</p>
            {facts.role === "coach" ? (
              <p>Sus clases no vuelven solas: tendrás que elegirlas otra vez en Horario.</p>
            ) : null}
          </>
        )
      ) : busy ? (
        <p role="status" className="text-club-soft">
          Un momento…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        {ready ? (
          <ClubButton tone={taking ? "danger" : "go"} disabled={busy} onClick={() => void confirm()}>
            {taking ? "Quitar el acceso" : "Devolver el acceso"}
          </ClubButton>
        ) : !facts && !busy ? (
          <ClubButton
            tone="soft"
            onClick={() => {
              setError("");
              readAgain();
            }}
          >
            Volver a intentarlo
          </ClubButton>
        ) : null}
        <ClubButton tone="ghost" onClick={onClose}>
          {facts && !ready ? "Cerrar" : "Cancelar"}
        </ClubButton>
      </p>
    </div>
  );
}
