import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { weekView, type BusinessWeekView } from "../domain/view";
import { readClubFacts } from "./read-facts";

/** The week of a club, for a scope that `isBusinessWeekOffered` has let in. What it is worked out from stays here. */
export async function getBusinessWeek(scope: OwnerScope, now = new Date()): Promise<BusinessWeekView> {
  const [facts, answers] = await Promise.all([readClubFacts(scope, now), areFamilyAnswersAvailable()]);
  return weekView(facts, scope.organization.id, answers ? "/owner/avisos" : "/owner/familias");
}
