import { CoachShell } from "@/components/club/coach/CoachShell";
import { NewPlan } from "@/components/club/coach/NewPlan";
import { isClassBuilderEnabled } from "@/modules/class-builder/config";

import { requireOpenCoach } from "../../_lib/coach-user";
import { libraryFor } from "../../_lib/library";

export const dynamic = "force-dynamic";

export default async function NewCoachPlanPage() {
  const { user, account, club } = await requireOpenCoach("/entrenadora/planes/nuevo");
  return (
    <CoachShell active="plans" email={user.email} club={club}>
      <NewPlan builder={isClassBuilderEnabled() ? {} : undefined} disciplines={account.disciplines} {...await libraryFor(account.disciplines)} />
    </CoachShell>
  );
}
