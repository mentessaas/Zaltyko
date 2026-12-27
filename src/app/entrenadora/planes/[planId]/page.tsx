import { notFound } from "next/navigation";

import { CoachShell } from "@/components/club/coach/CoachShell";
import { PlanSheet } from "@/components/club/coach/PlanSheet";
import { isClassBuilderEnabled } from "@/modules/class-builder/config";
import { getCoachPlan } from "@/modules/coach-account/application/coach-account";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { requireOpenCoach } from "../../_lib/coach-user";
import { libraryFor } from "../../_lib/library";

export const dynamic = "force-dynamic";

export default async function CoachPlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const { user, account, club } = await requireOpenCoach(`/entrenadora/planes/${planId}`);
  const plan = await getCoachPlan(user.id, planId).catch((error: unknown) => {
    if (error instanceof OperationalError && error.status === 404) notFound();
    throw error;
  });
  return (
    <CoachShell active="plans" email={user.email} club={club}>
      <PlanSheet key={plan.revision} plan={plan} builder={isClassBuilderEnabled() ? {} : undefined} disciplines={account.disciplines} {...await libraryFor(account.disciplines)} />
    </CoachShell>
  );
}
