import Link from "next/link";
import { notFound } from "next/navigation";

import { CoachCard } from "@/components/club/coach/CoachCard";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { ProfileScreen } from "@/components/club/coach/ProfileScreen";
import { ClubButton } from "@/components/club/controls";
import { getCoachProfile, isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME, COACH_PROFILE } from "@/modules/coach-account/domain/coach-account";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachProfilePage() {
  if (!(await isCoachProfileAvailable())) notFound();
  const { user, account, club } = await requireOpenCoach(COACH_PROFILE);
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <CoachCard account={account}>
        <ClubButton asChild tone="onGroup">
          <Link href={`${COACH_HOME}/curriculum`}>Ver mi currículum</Link>
        </ClubButton>
        <ClubButton asChild tone="ghost">
          <Link href={`${COACH_HOME}/cuenta`} className="underline">
            Cambiar mi ficha
          </Link>
        </ClubButton>
      </CoachCard>
      <ProfileScreen profile={await getCoachProfile(user.id)} supportHref="/contact?type=support" />
      <p className="mt-10 max-w-[62ch] text-club-soft">
        Tu perfil solo lo ves tú. El certificado de delitos sexuales no va aquí: te lo pide y lo guarda cada club.
      </p>
    </CoachShell>
  );
}
