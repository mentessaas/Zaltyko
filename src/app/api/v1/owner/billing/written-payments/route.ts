import type { NextResponse } from "next/server";
import { z } from "zod";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getLimitForRoute, getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { listWrittenPayments, undoWrittenPayment } from "@/modules/billing/application/written-payments";
import { type OwnerScope, resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const listSchema = z.object({ organizationId: z.guid(), locationId: z.guid().optional(), familyId: z.guid() }).strict();
const undoSchema = z.object({ organizationId: z.guid(), paymentId: z.guid() }).strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

async function answer<Input extends { organizationId: string; locationId?: string }>(
  request: Request,
  read: () => Promise<Input | null>,
  work: (input: Input, scope: OwnerScope, userId: string) => Promise<unknown>
) {
  const user = await getCurrentUser(request);
  if (!user) return problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para ver los pagos.", type: "authentication-required" });
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return problemResponse({ status: 403, title: "Origen no válido", detail: "Origen de la solicitud no válido.", type: "invalid-origin" });
  }
  const input = await read();
  if (!input) return problemResponse({ status: 400, title: "Solicitud no válida", detail: "La solicitud no es válida.", type: "invalid-written-payment" });
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: input.organizationId, locationId: input.locationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...getLimitForRoute(new URL(request.url).pathname) });
    if (!limit.success) return rateLimitExceededResponse(limit);
    return noStore(apiSuccess(await work(input, scope, user.id)));
  } catch (error) {
    if (error instanceof OperationalError) return operationalProblem(error);
    throw error;
  }
}

/** The payments of a family that were written by hand. */
// @auth-flexible route-guard-reason: verifies the session, resolves the membership with resolveOwnerScope, and the service answers only to owner and admin within their sites.
export async function GET(request: Request) {
  return answer(
    request,
    async () => listSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams)).data ?? null,
    async ({ familyId }, scope) => ({ payments: await listWrittenPayments(scope, familyId) })
  );
}

/** Takes back one that was a mistake. */
// @auth-flexible route-guard-reason: same origin and session first; the service repeats owner/admin with access to the site of the payment inside the locked transaction.
export async function DELETE(request: Request) {
  return answer(
    request,
    async () => undoSchema.safeParse(await request.json().catch(() => null)).data ?? null,
    (input, scope, userId) => undoWrittenPayment({ ...input, actor: { userId, memberId: scope.member.id } })
  );
}
