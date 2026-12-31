import { z } from "zod";

import { invalidInput } from "@/app/api/v1/owner/session-plan-http";
import { commandCamp } from "@/modules/camps/application/camps";
import { campCommandSchema } from "@/modules/camps/domain/camp";

import { campCommand } from "../http";

export const maxDuration = 300;

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and requireCamps only its owner or admin with every site. It changes one camp of that organization.
export async function POST(request: Request, { params }: { params: Promise<{ campId: string }> }) {
  const campId = z.guid().safeParse((await params).campId);
  if (!campId.success) return invalidInput("No se ha podido leer qué campus es.", "invalid-camp");
  return campCommand(request, campCommandSchema, async ({ scope, userId, body }) => ({ tell: await commandCamp({ scope, userId, campId: campId.data, command: body }) }));
}
