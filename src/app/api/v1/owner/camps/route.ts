import { createCamp } from "@/modules/camps/application/camps";
import { createCampSchema } from "@/modules/camps/domain/camp";

import { campCommand } from "./http";

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and requireCamps only its owner or admin with every site. It publishes a camp of that organization.
export function POST(request: Request) {
  return campCommand(request, createCampSchema, async ({ scope, userId, body }) => ({ id: await createCamp({ scope, userId, clientRequestId: body.clientRequestId, camp: body.camp }) }));
}
