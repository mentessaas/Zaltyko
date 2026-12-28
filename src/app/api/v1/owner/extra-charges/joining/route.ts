import type { NextResponse } from "next/server";
import { z } from "zod";

import { chargeJoining, chargeJoiningSchema, getJoinQuestion } from "@/modules/extra-charges/application/joining";

import { answer, keySchema } from "../http";

const querySchema = z.object({ organizationId: z.guid(), locationId: z.guid().optional(), athleteId: z.guid() }).strict();

/** What to ask about the enrolment of a girl who has just joined; `question` is null when there is nothing to ask. */
// @auth-flexible route-guard-reason: read-only; resolveOwnerScope admits only an active member of this organization, and getJoinQuestion answers null to whoever does not see its money, to who has not every site when a family would have to be written, and for a gymnast that is not at her sites.
export async function GET(request: Request): Promise<NextResponse> {
  return answer(request, (query) => {
    const asked = querySchema.safeParse(query);
    return asked.success
      ? { organizationId: asked.data.organizationId, locationId: asked.data.locationId ?? null, work: async (_who, scope) => ({ question: await getJoinQuestion(scope, asked.data.athleteId) }) }
      : null;
  }, "Recarga la página y vuelve a intentarlo.");
}

/** Writes down that she owes the enrolment and, if it was missing, who pays for her. It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and chargeJoining checks again in its transaction that she is its owner or administrator with the site of the gymnast, and with every site when it writes her family.
export async function POST(request: Request): Promise<NextResponse> {
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  return answer(request, (body) => {
    const asked = chargeJoiningSchema.safeParse(body);
    if (!asked.success || !key.success) return null;
    return { ...asked.data, work: (who) => chargeJoining({ ...asked.data, ...who, idempotencyKey: key.data }) };
  }, "Revisa el precio, la fecha y quién la paga.");
}
