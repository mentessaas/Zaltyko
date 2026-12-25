import Link from "next/link";
import { notFound } from "next/navigation";

import { CoachCard } from "@/components/club/coach/CoachCard";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { ProfileScreen } from "@/components/club/coach/ProfileScreen";
import { ClubButton } from "@/components/club/controls";
import { getCoachProfile, isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME, COACH_PROFILE } from "@/modules/coach-account/domain/coach-account";
import { isOnPaper } from "@/modules/coach-account/domain/coach-profile";
import { getMyAvatar } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import { STAFF_AVATAR_PAGE } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachProfilePage() {
  if (!(await isCoachProfileAvailable())) notFound();
  const { user, account, club } = await requireOpenCoach(COACH_PROFILE);
  const [profile, avatar] = await Promise.all([getCoachProfile(user.id), getMyAvatar(user.id)]);
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <CoachCard account={account} avatar={avatar?.saved}>
        {/* With nothing to print, the first thing to do is below. */}
        {profile.entries.some(isOnPaper) ? (
          <ClubButton asChild tone="onGroup">
            <Link href={`${COACH_HOME}/curriculum`}>Ver mi currículum</Link>
          </ClubButton>
        ) : null}
        <Link
          href={`${COACH_HOME}/cuenta`}
          className="inline-flex min-h-12 items-center font-bold underline underline-offset-4"
        >
          Cambiar mi nombre o zona
        </Link>
        {avatar ? (
          <Link
            href={`${STAFF_AVATAR_PAGE}?desde=perfil`}
            className="inline-flex min-h-12 items-center font-bold underline underline-offset-4"
          >
            {avatar.saved ? "Cambiar mi avatar" : "Crear mi avatar"}
          </Link>
        ) : null}
      </CoachCard>
      <ProfileScreen profile={profile} supportHref="/contact?type=support" />
      <p className="mt-10 max-w-[62ch] text-club-soft">
        Tu perfil solo lo ves tú.
        {account.countryCode === "ES"
          ? " El certificado de delitos sexuales no va aquí: te lo pide y lo guarda cada club."
          : ""}
      </p>
    </CoachShell>
  );
}
