import { z } from "zod";

import { getClubHome } from "@/modules/owner-dashboard/application/club-home";

import { appRead, scopeOf } from "../read";

const query = z.object({ organizationId: z.guid() }).strict();

// @auth-flexible route-guard-reason: appRead resolves the signed-in user with getCurrentUser before the query is read; scopeOf with the management surface leaves coaches out, and getClubHome only gives the team and the plan to who may see them. Read-only: names and roles, no contacts and no invitations.
export async function GET(request: Request) {
  return appRead(request, query, async (userId, { organizationId }) => {
    const home = await getClubHome(await scopeOf(userId, { organizationId }, "management"), userId);
    return {
      groups: home.groups.map(({ groupId, name, memberCount, look }) => ({ groupId, name, memberCount, look })),
      team: home.team?.people.map(({ key, name, role, you, groupIds }) => ({ key, name, role, you, groupIds })) ?? null,
      plan: home.plan,
    };
  });
}
