import { z } from "zod";

import { getFamilyHome } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { recordFamilyPortalView } from "@/modules/habitual-use/application/usage-events";

import { appRead } from "../read";

const query = z.object({ athleteId: z.guid() }).strict();

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before the query is read; getFamilyHome begins with the read that decides whether this account may see that gymnast and answers 404 for a foreign, unknown or unlinked one. Read-only.
export async function GET(request: Request) {
  return appRead(request, query, async (userId, { athleteId }) => {
    const now = new Date();
    const access = await resolveFamilyPortalAccess({ userId });
    // The app does not paint her 3D gymnast yet, and it keeps on the phone whatever it is sent.
    const { avatar: _avatar, ...home } = await getFamilyHome({ userId, access, athleteId, now });
    await recordFamilyPortalView({ organizationId: home.overview.organizationId, userId });
    return { ...home, readAt: now.toISOString() };
  });
}
