import Link from "next/link";
import { redirect } from "next/navigation";

import { CoachShell } from "@/components/club/coach/CoachShell";
import { ClubButton } from "@/components/club/controls";
import { EmptyStage } from "@/components/club/EmptyStage";
import { findCoachEntry } from "@/modules/coach-account/application/coach-account";

import { requireCoachUser } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachStoppedPage() {
  const user = await requireCoachUser("/entrenadora");
  if ((await findCoachEntry(user.id)).state !== "suspended") redirect("/entrenadora");
  return (
    <CoachShell active={null} email={user.email} tabs={false}>
      <EmptyStage
        of="perdida"
        as="h1"
        title="Tu espacio está parado"
        actions={
          <ClubButton asChild>
            <Link href="/contact">Escribirnos</Link>
          </ClubButton>
        }
      >
        <p>Lo que guardaste sigue ahí. Escríbenos y lo miramos contigo.</p>
      </EmptyStage>
    </CoachShell>
  );
}
