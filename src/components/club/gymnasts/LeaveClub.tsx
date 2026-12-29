"use client";

import { useEffect, useRef, useState } from "react";

import { GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

import { ClubButton } from "../controls";
import { useSend } from "../use-send";
import { joinNames } from "./facts";

/** She leaves the club, or comes back to it. Nothing is deleted either way. */
export function LeaveClub({
  organizationId,
  locationId,
  record,
  onBusy,
  onChanged,
}: {
  organizationId: string;
  locationId: string;
  record: AthleteRecord;
  onBusy: (busy: boolean) => void;
  onChanged: () => void;
}) {
  const { athleteId, givenName, isActive } = record.athlete;
  const [asking, setAsking] = useState(false);
  const { busy, again, held, error, setError, send } = useSend();
  const question = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (asking) question.current?.focus();
  }, [asking]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const change = () =>
    send(
      { url: `/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/archive`, method: isActive ? "POST" : "DELETE", body: { organizationId, locationId }, name: "club-gymnast-leave" },
      () => {
        setAsking(false);
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
        onChanged();
      }
    );
  const problem = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (!isActive) {
    return (
      <div className="grid justify-items-start gap-2.5">
        <p>{givenName} dejó el club. Si vuelve, recuperas su ficha con todo su historial, y después la pones en su grupo.</p>
        {problem}
        <ClubButton aria-disabled={busy} onClick={() => void change()}>
          {busy ? "Un momento…" : again ? "Volver a intentarlo" : `${givenName} vuelve al club`}
        </ClubButton>
      </div>
    );
  }
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => {
          setError("");
          setAsking(true);
        }}
        className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
      >
        {givenName} deja el club
      </button>
    );
  }
  const leaves = [...new Set([...record.groups, ...record.classes].map(({ name }) => name))];
  return (
    <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
      <p ref={question} tabIndex={-1} className="font-semibold outline-none">
        ¿{givenName} deja el club?
      </p>
      <ul className="grid list-disc gap-1.5 pl-5">
        {leaves.length ? <li>Desde hoy no está en {joinNames(leaves)} ni sale en las listas.</li> : null}
        <li>No se le preparan más cuotas, tampoco la de este mes si aún no la has preparado. Lo que ya se debe se sigue debiendo.</li>
        <li>Su ficha y su historial se guardan. La encuentras en «Ver fichas archivadas» y puede volver cuando quiera.</li>
        <li>A la familia no le llega ningún aviso.</li>
      </ul>
      {problem}
      <p className="flex flex-wrap gap-2">
        <ClubButton tone="danger" aria-disabled={busy} onClick={() => void change()}>
          {busy ? "Un momento…" : again ? "Volver a intentarlo" : "Sí, deja el club"}
        </ClubButton>
        <ClubButton tone="soft" disabled={held} onClick={() => setAsking(false)}>
          No, sigue
        </ClubButton>
      </p>
    </div>
  );
}
