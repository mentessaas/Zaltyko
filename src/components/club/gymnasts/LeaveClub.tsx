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
  /** What she is now, from the answer until the record is read again. */
  const [done, setDone] = useState<boolean | null>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (asking) question.current?.focus();
  }, [asking]);
  useEffect(() => {
    if (done !== null) answer.current?.focus({ preventScroll: true });
  }, [done]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const change = () =>
    send(
      { url: `/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/archive`, method: isActive ? "POST" : "DELETE", body: { organizationId, locationId }, name: "club-gymnast-leave" },
      () => {
        setAsking(false);
        setDone(!isActive);
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
        onChanged();
      }
    );
  const problem = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  const said = (
    <p ref={answer} role="status" tabIndex={-1} className="rounded-2xl bg-club-fill px-4 py-3 outline-none empty:hidden">
      {done === null ? "" : done ? record.groups.length ? "" : `${givenName} ha vuelto. Elige su grupo en «Entrena».` : `${givenName} ya no está en el club.`}
    </p>
  );
  if (done !== null && done !== isActive) return said;
  if (!isActive) {
    return (
      <div className="grid justify-items-start gap-2.5">
        {said}
        <p>{done === null ? `${givenName} dejó el club. ` : ""}Si vuelve, recuperas su ficha con todo su historial, y después eliges su grupo.</p>
        {problem}
        <ClubButton aria-disabled={busy} onClick={() => void change()}>
          {busy ? "Un momento…" : again ? "Volver a intentarlo" : "Vuelve al club"}
        </ClubButton>
      </div>
    );
  }
  if (!asking) {
    return (
      <div className="grid justify-items-start gap-2.5">
        {said}
        <button
        ref={opener}
        type="button"
        onClick={() => {
          setDone(null);
          setError("");
          setAsking(true);
        }}
        className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
      >
        Deja el club
      </button>
      </div>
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
        <ClubButton tone="soft" disabled={held} onClick={() => {
          setAsking(false);
          requestAnimationFrame(() => opener.current?.focus());
        }}>
          No, sigue
        </ClubButton>
      </p>
    </div>
  );
}
