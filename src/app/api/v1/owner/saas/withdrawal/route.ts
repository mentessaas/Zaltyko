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
import {
  getOwnerContractWithdrawal,
  withdrawOwnerContract,
} from "@/modules/saas-billing/application/contract-withdrawal-service";
import { saasHttpErrorCode } from "@/modules/saas-billing/application/http-error";
import { hasSameOrigin, resolveSaasOwnerScope } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/** Stripe is asked several things in a row, and none may be left halfway. */
export const maxDuration = 60;

const readSchema = z.object({ organizationId: z.string().uuid() }).strict();
const confirmSchema = z.object({ organizationId: z.string().uuid(), confirm: z.literal(true) }).strict();

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

async function answer(
  request: Request,
  organizationId: (request: Request) => Promise<string | null>,
  action: typeof getOwnerContractWithdrawal
) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(apiError("UNAUTHENTICATED", "Inicia sesión para continuar.", 401));
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return noStore(apiError("FORBIDDEN", "Origen de la solicitud no válido.", 403));
  }
  const requested = await organizationId(request);
  if (!requested) return noStore(apiError("VALIDATION_ERROR", "La solicitud no es válida.", 400));
  try {
    const scope = await resolveSaasOwnerScope({ userId: user.id, organizationId: requested });
    const limit = await rateLimit({
      identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organizationId),
      ...getLimitForRoute(new URL(request.url).pathname),
    });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess({ withdrawal: await action({ userId: user.id, organizationId: scope.organizationId }) }));
  } catch (error) {
    if (error instanceof OperationalError) {
      return noStore(apiError(saasHttpErrorCode(error), error.message, error.status, error.details));
    }
    return noStore(apiError("BILLING_SCHEMA_UNAVAILABLE", "No hemos podido consultar el contrato.", 503));
  }
}

// @auth-flexible route-guard-reason: direct active Owner membership is resolved server-side before anything is read.
export async function GET(request: Request) {
  return answer(
    request,
    async () => readSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams)).data?.organizationId ?? null,
    getOwnerContractWithdrawal
  );
}

// @auth-flexible route-guard-reason: cookie mutations require same-origin; contract, amount and recipient are resolved server-side.
export async function POST(request: Request) {
  return answer(
    request,
    async () => confirmSchema.safeParse(await request.json().catch(() => null)).data?.organizationId ?? null,
    withdrawOwnerContract
  );
}
