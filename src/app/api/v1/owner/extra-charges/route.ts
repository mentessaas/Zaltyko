import type { NextResponse } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { prepareExtraCharges, prepareExtraSchema, type Sites, sitesOf, undoExtraCharges, undoExtraSchema } from "@/modules/extra-charges/application/extra-charges";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };
const keySchema = z.string().trim().min(8).max(120);

type Who = { organizationId: string; sites: Sites; actor: { userId: string; memberId: string } };
type Asked = { organizationId: string; locationId: string | null; work: (who: Who) => Promise<unknown> };

async function answer(request: Request, read: (body: unknown) => Asked | null, wrong: string): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const asked = read(await request.json().catch(() => null));
  if (!asked) return invalidInput(wrong, "invalid-extra-charge");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: asked.organizationId, ...(asked.locationId ? { locationId: asked.locationId } : {}) });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await asked.work({ organizationId: scope.organization.id, sites: sitesOf(scope), actor: { userId: user.id, memberId: scope.member.id } })));
  } catch (error) {
    return planError(error);
  }
}

/** Writes down what each family owes for an enrolment, a licence, a competition… It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and prepareExtraCharges checks again in its transaction that she is its owner or administrator with each site and that every gymnast and payer is of the same organization.
export async function POST(request: Request): Promise<NextResponse> {
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  return answer(request, (body) => {
    const asked = prepareExtraSchema.safeParse(body);
    if (!asked.success || !key.success) return null;
    return { ...asked.data, work: (who) => prepareExtraCharges({ ...asked.data, ...who, idempotencyKey: key.data }) };
  }, "Revisa el nombre, el precio y la fecha.");
}

/** Takes back what was prepared by mistake and nobody has paid. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and undoExtraCharges checks again in its transaction that she is its owner or administrator with each site.
export async function DELETE(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = undoExtraSchema.safeParse(body);
    return asked.success ? { ...asked.data, work: (who) => undoExtraCharges({ ...asked.data, ...who }) } : null;
  }, "Recarga la página y vuelve a intentarlo.");
}
