import { z } from "zod";

import { getFeeOwners } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { getFamilyFees } from "@/modules/family-portal/application/family-portal-reads";

import { appRead } from "../../read";

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before anything is read; getFamilyFees only gives the invoices of families this account pays for, and getFeeOwners only names gymnasts it may see. Read-only, no input from the client.
export async function GET(request: Request) {
  return appRead(request, z.object({}).strict(), async (userId) => {
    const [access, academies] = await Promise.all([resolveFamilyPortalAccess({ userId }), getFamilyFees({ userId })]);
    return {
      readAt: new Date().toISOString(),
      academies,
      owners: await getFeeOwners({ userId, access, fees: academies }),
    };
  });
}
