import { z } from "zod";

import { invalidInput } from "@/app/api/v1/owner/session-plan-http";
import { commandSignup } from "@/modules/camps/application/camps";
import { signupCommandSchema } from "@/modules/camps/domain/camp";

import { campCommand } from "../../../http";

const paramsSchema = z.object({ campId: z.guid(), signupId: z.guid() });

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and requireCamps only its owner or admin with every site. It changes one place in a camp of that organization.
export async function POST(request: Request, { params }: { params: Promise<{ campId: string; signupId: string }> }) {
  const ids = paramsSchema.safeParse(await params);
  if (!ids.success) return invalidInput("No se ha podido leer de quién es la plaza.", "invalid-camp-signup");
  return campCommand(request, signupCommandSchema, async ({ scope, userId, body }) => ({ tell: await commandSignup({ scope, userId, ...ids.data, action: body.action }) }));
}
