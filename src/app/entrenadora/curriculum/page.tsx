import { notFound } from "next/navigation";

import { CoachShell } from "@/components/club/coach/CoachShell";
import { Curriculum } from "@/components/club/coach/Curriculum";
import { getCoachProfile, isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachCurriculumPage() {
  if (!(await isCoachProfileAvailable())) notFound();
  const { user, account, club } = await requireOpenCoach(`${COACH_HOME}/curriculum`);
  const { entries } = await getCoachProfile(user.id);
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <Curriculum
        account={account}
        email={user.email}
        // What a club has not said yes to never leaves her profile.
        entries={entries.filter((entry) => !entry.club || entry.club.answer === "yes")}
      />
    </CoachShell>
  );
}
