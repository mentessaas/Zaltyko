import { z } from "zod";

import { logger } from "@/lib/logger";
import { getFeeOwners } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { getFamilyFees } from "@/modules/family-portal/application/family-portal-reads";
import { getFamilyInstalments } from "@/modules/season-fees/application/family-instalments";
import { getFamilyDiscounts } from "@/modules/sister-discount/application/family-sister-discount";

import { appRead } from "../../read";

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before anything is read; getFamilyFees, getFamilyDiscounts and getFamilyInstalments only give the invoices of families this account pays for, and getFeeOwners only names gymnasts it may see. Read-only, no input from the client.
export async function GET(request: Request) {
  return appRead(request, z.object({}).strict(), async (userId) => {
    // What she owes never waits for what is only told: without the discounts or the instalments to come, the fees are shown just the same.
    const told = <Value,>(read: Promise<Record<string, Value[]>>, event: string) =>
      read.catch((error: unknown): Record<string, Value[]> => {
        logger.error(event, error);
        return {};
      });
    const [access, academies, discounts, coming] = await Promise.all([
      resolveFamilyPortalAccess({ userId }),
      getFamilyFees({ userId }),
      told(getFamilyDiscounts({ userId }), "family_portal.discounts_failed"),
      told(getFamilyInstalments({ userId }), "family_portal.instalments_failed"),
    ]);
    return {
      readAt: new Date().toISOString(),
      academies,
      discounts,
      coming,
      owners: await getFeeOwners({ userId, access, fees: academies }),
    };
  });
}
