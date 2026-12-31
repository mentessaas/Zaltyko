import { after } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { confirmBooking } from "@/modules/trial-booking/application/bookings";
import { deliverBookingMail } from "@/modules/trial-booking/application/rounds";

const LIMIT = { limit: 60, window: 60 };
const bodySchema = z.object({ organizationId: z.guid(), expectedRevision: z.number().int().positive().optional(), version: z.number().int().positive() }).strict();

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active owner, admin or manager of this organization, and the service changes only a booking of that organization in one of the sites of that scope.
export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  const requestId = z.guid().safeParse((await params).requestId);
  if (!body.success || !requestId.success) return invalidInput("No se ha podido leer qué prueba es.", "invalid-trial-booking");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    const bookingId = await confirmBooking({ scope, userId: user.id, requestId: requestId.data, version: body.data.version });
    after(() => deliverBookingMail(bookingId));
    return noStore(apiSuccess({ saved: true }));
  } catch (error) {
    return planError(error);
  }
}
