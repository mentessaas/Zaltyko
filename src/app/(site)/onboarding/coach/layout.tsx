import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { isCoachAccountAvailable } from "@/modules/coach-account/application/coach-account";
import { COACH_START } from "@/modules/coach-account/domain/coach-account";

export const dynamic = "force-dynamic";

/** The old one looks for academies of the retired system. A coach's own space takes its place (ADR-0036). */
export default async function CoachOnboardingLayout({ children }: { children: ReactNode }) {
  if (await isCoachAccountAvailable()) redirect(COACH_START);
  return children;
}
