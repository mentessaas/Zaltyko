/** Who pays less in a home, for the account that pays in it. */
import { db } from "@/db";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { isSisterDiscountEnabled } from "../config";
import { readPercentsToTell } from "./sister-discount";

export interface FamilyDiscount {
  name: string;
  percentOff: number;
  /** The month in which it begins, when it is not this one yet. */
  from: string | null;
}

/** By academy. As every reading of the portal, it finds out by itself what this account may see. */
export async function getFamilyDiscounts({ userId, now = new Date() }: { userId: string; now?: Date }): Promise<Record<string, FamilyDiscount[]>> {
  if (!isSisterDiscountEnabled()) return {};
  const { academies } = await resolveFamilyPortalAccess({ userId, now });
  const all: Record<string, FamilyDiscount[]> = {};
  for (const { organizationId, feeFamilyIds, athletes, timezone } of academies) {
    if (!feeFamilyIds.length) continue;
    const { from, percents } = await readPercentsToTell(db, organizationId, todayIn(timezone, now), [...feeFamilyIds]);
    const found = athletes.flatMap(({ athleteId, displayName }) => (percents.has(athleteId) ? [{ name: displayName, percentOff: percents.get(athleteId)!, from }] : []));
    if (found.length) all[organizationId] = found;
  }
  return all;
}
