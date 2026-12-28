import { NextResponse } from "next/server";
import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getLimitForRoute,
  getVerifiedTenantRateLimitIdentifier,
  rateLimit,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { cancelClubClosure, getClubClosure, requestClubClosure } from "@/modules/data-rights/application/club-closure";
import { hasSameOrigin, resolveSaasOwnerScope } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const maxDuration = 60;

const clubSchema = z.object({ organizationId: z.string().uuid() }).strict();
const requestSchema = z.object({ organizationId: z.string().uuid(), clubName: z.string().trim().min(1).max(300) }).strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

async function answer<Input extends { organizationId: string }>(
  request: Request,
  read: () => Promise<Input | null>,
  action: (input: Input & { userId: string }) => Promise<unknown>
) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(apiError("UNAUTHENTICATED", "Inicia sesión para continuar.", 401));
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return noStore(apiError("FORBIDDEN", "Origen de la solicitud no válido.", 403));
  }
  const input = await read();
  if (!input) return noStore(apiError("VALIDATION_ERROR", "La solicitud no es válida.", 400));
  try {
    const scope = await resolveSaasOwnerScope({ userId: user.id, organizationId: input.organizationId });
    const limit = await rateLimit({
      identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organizationId),
      ...getLimitForRoute(new URL(request.url).pathname),
    });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess({ club: await action({ ...input, userId: user.id }) }));
  } catch (error) {
    if (error instanceof OperationalError) return noStore(apiError(error.code, error.message, error.status));
    return noStore(apiError("CLUB_CLOSURE_UNAVAILABLE", "No hemos podido hacerlo. Vuelve a intentarlo.", 503));
  }
}

// @auth-flexible route-guard-reason: direct active Owner membership is resolved server-side before anything is read.
export async function GET(request: Request) {
  return answer(request, async () => clubSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams)).data ?? null, getClubClosure);
}

// @auth-flexible route-guard-reason: cookie mutations require same-origin; only an active Owner who writes the name of the club may ask.
export async function POST(request: Request) {
  return answer(request, async () => requestSchema.safeParse(await request.json().catch(() => null)).data ?? null, requestClubClosure);
}

// @auth-flexible route-guard-reason: cookie mutations require same-origin; only an active Owner may keep the club.
export async function DELETE(request: Request) {
  return answer(request, async () => clubSchema.safeParse(await request.json().catch(() => null)).data ?? null, cancelClubClosure);
}
