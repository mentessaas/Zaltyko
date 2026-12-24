import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CoachShell } from "@/components/club/coach/CoachShell";
import { Curriculum } from "@/components/club/coach/Curriculum";
import { getCoachProfile, isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";
import { isOnPaper } from "@/modules/coach-account/domain/coach-profile";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

const HERE = `${COACH_HOME}/curriculum`;

/** The browser gives the PDF the name of the page. */
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isCoachProfileAvailable())) return {};
  return { title: { absolute: `Currículum de ${(await requireOpenCoach(HERE)).account.displayName}` } };
}

export default async function CoachCurriculumPage() {
  if (!(await isCoachProfileAvailable())) notFound();
  const { user, account, club } = await requireOpenCoach(HERE);
  const { entries } = await getCoachProfile(user.id);
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <Curriculum
        account={account}
        email={user.email}
        entries={entries.filter(isOnPaper)}
      />
    </CoachShell>
  );
}
