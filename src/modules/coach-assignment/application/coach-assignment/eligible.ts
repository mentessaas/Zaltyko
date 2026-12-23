import { db } from "@/db";
import type { CoachRef } from "@/modules/coach-assignment/domain/coach-assignment";

import { eligibleCoaches } from "./queries";
import { isCoachAssignmentAvailableForPage } from "./storage";

/**
 * Who can be named at each site, to choose from before a class exists. Null
 * while naming coaches is not available. The caller passes the sites of a
 * management scope it already resolved; naming somebody checks it all again.
 */
export async function getEligibleCoachesBySite(input: {
  organizationId: string;
  locationIds: readonly string[];
}): Promise<Record<string, CoachRef[]> | null> {
  if (!(await isCoachAssignmentAvailableForPage(db))) return null;
  return Object.fromEntries(
    await Promise.all(
      input.locationIds.map(
        async (locationId) =>
          [locationId, await eligibleCoaches(db, { organizationId: input.organizationId, locationId })] as const
      )
    )
  );
}
