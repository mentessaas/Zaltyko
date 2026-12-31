"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { saveNote } from "@/components/club/admin/AskClub";
import { ClubButton } from "@/components/club/controls";
import { errorText } from "@/lib/club-ui/request";

/** A trial of whoever runs Zaltyko does not count with the clubs that came by themselves. */
export function MineToggle({ organizationId, mine }: { organizationId: string; mine: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = async () => {
    setBusy(true);
    setError("");
    try {
      await saveNote(organizationId, mine ? "real" : "mine");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ClubButton tone="soft" disabled={busy} onClick={() => void change()}>
        {mine ? "Contarlo como los demás" : "Es una prueba mía"}
      </ClubButton>
      {error ? (
        <p role="alert" className="mt-2 font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </>
  );
}
