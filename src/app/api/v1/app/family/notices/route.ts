import { z } from "zod";

import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { listFamilyNotices } from "@/modules/family-access/application/family-notice-reads";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { appRead } from "../../read";

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before anything is read; listFamilyNotices only gives the notices sent to this account. Read-only, no input from the client.
export async function GET(request: Request) {
  return appRead(request, z.object({}).strict(), async (userId) => {
    if (!(await isFamilyAccessAvailableForPage())) {
      throw new OperationalError("NOT_FOUND", "Los avisos no están disponibles ahora.", 404);
    }
    return { readAt: new Date().toISOString(), academies: await listFamilyNotices({ userId }) };
  });
}
