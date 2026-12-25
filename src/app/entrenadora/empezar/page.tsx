import { redirect } from "next/navigation";

import { CoachAccountForm } from "@/components/club/coach/CoachAccountForm";
import { EntryShell } from "@/components/club/entry/EntryShell";
import { findCoachEntry } from "@/modules/coach-account/application/coach-account";

import { requireCoachUser } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachStartPage() {
  const user = await requireCoachUser("/entrenadora/empezar");
  if ((await findCoachEntry(user.id)).state !== "none") redirect("/entrenadora");
  return (
    <EntryShell
      title="Tu espacio de entrenadora"
      description="Es gratis y es tuyo: tus planes se quedan contigo aunque cambies de club."
      backHref="/"
      backLabel="Salir"
    >
      <CoachAccountForm account={null} name={user.name} />
    </EntryShell>
  );
}
