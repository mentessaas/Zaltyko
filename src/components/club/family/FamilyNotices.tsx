"use client";

import { useEffect, useRef, useState } from "react";

import { familyRequest } from "@/components/family-portal/family-access-fetch";
import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { FamilyQuestion, type AskedQuestion } from "./FamilyQuestion";

export interface FamilyNoticesAcademy {
  organizationId: string;
  organizationName: string;
  preferences: { emailSessionChanges: boolean; emailManualNotices: boolean };
  /** `when` is written in the server, with the calendar of the club. */
  notices: Array<{
    id: string;
    title: string;
    body: string;
    when: string;
    readAt: string | null;
    question?: AskedQuestion | null;
  }>;
}

/** The server takes this many at once. */
const READ_AT_ONCE = 50;

/**
 * What the club has told this account. Opening it is reading it, and the club
 * sees who has; they stay marked as new until the next visit.
 */
export function FamilyNotices({ academies }: { academies: FamilyNoticesAcademy[] }) {
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    const unread = academies.flatMap(({ notices }) => notices.filter(({ readAt }) => !readAt).map(({ id }) => id));
    if (unread.length) void familyRequest("/api/v1/family/notices/read", { noticeIds: unread.slice(0, READ_AT_ONCE) });
  }, [academies]);

  return (
    <div className="grid max-w-[760px] gap-12">
      {academies.map((academy) => (
        <section
          key={academy.organizationId}
          aria-label={academies.length > 1 ? academy.organizationName : "Avisos del club"}
        >
          {academies.length > 1 ? (
            <h2 className="mb-2 break-words text-2xl font-bold">{academy.organizationName}</h2>
          ) : null}
          {academy.notices.length ? (
            <ul>
              {academy.notices.map((notice) => (
                <li key={notice.id} className="border-t border-club-line py-4 first:border-0">
                  <p className="break-words text-lg font-semibold leading-snug">{notice.title}</p>
                  <p className="mt-1 whitespace-pre-line break-words">{notice.body}</p>
                  {notice.question ? (
                    <FamilyQuestion noticeId={notice.id} title={notice.title} question={notice.question} />
                  ) : null}
                  <p className="mt-1 text-club-soft">
                    {notice.readAt ? null : <b className="font-semibold text-club-ink">Nuevo. </b>}
                    {notice.when}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-club-soft">Cuando el club cambie una clase o te escriba, lo verás aquí.</p>
          )}
          <Emails academy={academy} />
        </section>
      ))}
    </div>
  );
}

const EMAILS = [
  { id: "emailSessionChanges", label: "Cuando se cambia o se cancela una clase" },
  { id: "emailManualNotices", label: "Cuando el club escribe un aviso" },
] as const;

function Emails({ academy }: { academy: FamilyNoticesAcademy }) {
  const [wanted, setWanted] = useState(academy.preferences);
  const [stored, setStored] = useState(academy.preferences);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error: boolean; text: string } | null>(null);
  const changed = EMAILS.some(({ id }) => wanted[id] !== stored[id]);

  async function save() {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    const result = await familyRequest(
      "/api/v1/family/notification-preferences",
      { organizationId: academy.organizationId, ...wanted },
      { method: "PUT" }
    );
    setBusy(false);
    if (result.ok) setStored(wanted);
    setSaid(result.ok ? { error: false, text: "Guardado." } : { error: true, text: result.message });
  }

  return (
    <fieldset className="mt-6 rounded-[22px] bg-club-fill p-5">
      <legend className="sr-only">Correos de {academy.organizationName}</legend>
      <p aria-hidden="true" className="mb-2 font-semibold">
        Avísame también por correo
      </p>
      {EMAILS.map(({ id, label }) => (
        <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5 leading-snug">
          <input
            type="checkbox"
            checked={wanted[id]}
            disabled={busy}
            onChange={(event) => {
              setSaid(null);
              setWanted((all) => ({ ...all, [id]: event.target.checked }));
            }}
            className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          {label}
        </label>
      ))}
      {changed ? (
        <ClubButton disabled={busy} onClick={() => void save()} className="mt-2">
          {busy ? "Guardando…" : "Guardar"}
        </ClubButton>
      ) : null}
      <p
        role={said?.error ? "alert" : "status"}
        className={cn("mt-1 empty:hidden", said?.error && "font-semibold text-club-due")}
      >
        {said?.text}
      </p>
    </fieldset>
  );
}
