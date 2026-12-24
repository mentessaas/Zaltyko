import { CoachShell } from "@/components/club/coach/CoachShell";
import { PlanList } from "@/components/club/coach/PlanList";
import { listCoachPlans } from "@/modules/coach-account/application/coach-account";

import { requireOpenCoach } from "./_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachPlansPage() {
  const { user, account, club } = await requireOpenCoach("/entrenadora");
  return (
    <CoachShell active="plans" email={user.email} club={club}>
      <PlanList name={account.displayName} plans={await listCoachPlans(user.id)} />
    </CoachShell>
  );
}
