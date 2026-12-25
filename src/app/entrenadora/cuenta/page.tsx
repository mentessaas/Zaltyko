import Link from "next/link";

import { CoachAccountForm } from "@/components/club/coach/CoachAccountForm";
import { CoachCard } from "@/components/club/coach/CoachCard";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { LeaveSpace } from "@/components/club/coach/LeaveSpace";
import { ClubButton } from "@/components/club/controls";
import { isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_PROFILE } from "@/modules/coach-account/domain/coach-account";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachAccountPage() {
  const { user, account, club } = await requireOpenCoach("/entrenadora/cuenta");
  const profile = await isCoachProfileAvailable();
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <CoachCard account={account}>
        {profile ? (
          <ClubButton asChild tone="onGroup">
            <Link href={COACH_PROFILE}>Volver a tu perfil</Link>
          </ClubButton>
        ) : null}
      </CoachCard>
      <div className="max-w-[560px]">
        <CoachAccountForm key={account.revision} account={account} />
        <LeaveSpace profile={profile} />
      </div>
    </CoachShell>
  );
}
