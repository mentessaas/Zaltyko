"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { ClubNote } from "@/modules/admin-desk/domain/desk";

import { ClubButton } from "../controls";

export const saveNote = (organizationId: string, state: ClubNote) =>
  clubRequest(`/api/super-admin/organizations/${organizationId}/note`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ state }),
  });

interface AskClubProps {
  organizationId: string;
  mail: string;
  subject: string;
  body: string;
  /** In the record of the club, which says apart whether it is a trial. */
  inRecord?: boolean;
}

/** The message, already written, and one button. Her own mail sends it: here it is only noted that she did. */
export function AskClub({ organizationId, mail, subject, body, inRecord = false }: AskClubProps) {
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const note = async (state: ClubNote) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await saveNote(organizationId, state);
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };
  return (
    <div className="club mt-5 rounded-[22px] bg-club-bg p-5 text-club-ink lg:p-6">
      <p className="font-semibold">{subject}</p>
      <p className="mt-2 max-w-[60ch] whitespace-pre-line break-words">{body}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {opened ? (
          <ClubButton disabled={busy} onClick={() => void note("written")}>
            {busy ? "Un momento…" : "Ya se lo he mandado"}
          </ClubButton>
        ) : (
          <ClubButton asChild>
            <a href={mail} onClick={() => setOpened(true)}>
              Abrirlo en mi correo
            </a>
          </ClubButton>
        )}
        <ClubButton tone="soft" disabled={busy} onClick={() => void note("later")}>
          Esta semana no
        </ClubButton>
        {inRecord ? null : (
          <ClubButton tone="ghost" disabled={busy} onClick={() => void note("mine")}>
            Es una prueba mía
          </ClubButton>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-3 font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </div>
  );
}
