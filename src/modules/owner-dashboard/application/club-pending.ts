import { logger } from "@/lib/logger";
import { listOwnerTrialRequests } from "@/modules/admissions/application/admission-requests";
import { directoryAccess } from "@/modules/owner-directory/application/access";
import { pendingFeesByFamily } from "@/modules/owner-directory/application/pending-fees";

import { getOwnerAttentionItems } from "./attention-items";
import type { OwnerScope } from "./owner-scope";

export interface ClubPending {
  /** People asking to try a class who have no answer yet. */
  requests: number;
  /** The latest of them, in the words of who asked. */
  request: { name: string; birthYear: number | null; askedBy: string } | null;
  /** Lists of the last days nobody took; the latest one comes with the classes. */
  missingLists: number;
  missingListId: string | null;
  /** Families with a fee past its date, by currency. Null for who may not see money. */
  owed: Array<{ currency: string; families: number; cents: number }> | null;
}

/** What waits for the direction. A coach only has her classes. If it fails, the day is still shown. */
export async function getClubPending(scope: OwnerScope): Promise<ClubPending | null> {
  if (scope.member.role === "coach") return null;
  // Every site of the person, as in the classes: `scope.locations` is only what she may see.
  const access = { ...directoryAccess(scope), locationIds: scope.locations.map((location) => location.id) };
  const everySite: OwnerScope = { ...scope, selectedLocationId: null, canViewOrganizationAggregate: true };
  try {
    const [attention, fees] = await Promise.all([
      getOwnerAttentionItems({ scope: everySite, includeFinancials: false }),
      access.canSeeMoney ? pendingFeesByFamily(access, { page: 1, pageSize: 1 }) : null,
    ]);
    const requests = attention.newTrialRequests ?? 0;
    const latest = requests
      ? (await listOwnerTrialRequests({ scope: everySite, view: "open", page: 1, pageSize: 1 })).items[0]
      : null;
    return {
      requests,
      request:
        latest?.status === "new"
          ? { name: latest.athleteGivenName, birthYear: latest.athleteBirthYear, askedBy: latest.contactName }
          : null,
      missingLists: attention.unrecordedSessions.count,
      missingListId: attention.unrecordedSessions.latest?.id ?? null,
      owed:
        fees?.totals.map((line) => ({
          currency: line.currency,
          families: line.overdueFamilies,
          cents: Number(line.overdueCents),
        })) ?? null,
    };
  } catch (error) {
    logger.error("Club day pending items failed", error);
    return null;
  }
}
