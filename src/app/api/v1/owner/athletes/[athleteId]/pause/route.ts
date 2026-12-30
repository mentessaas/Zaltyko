import type { NextResponse } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { changeGymnastPause, previewGymnastPause } from "@/modules/groups/application/gymnast-pause-service";
import { gymnastPauseSchema, type PauseWay } from "@/modules/groups/domain/gymnast-pause";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };
const paramsSchema = z.object({ athleteId: z.guid() });
const keySchema = z.string().trim().min(8).max(150);
type Context = { params: Promise<{ athleteId: string }> };
type Scope = { organizationId: string; athleteId: string; to: PauseWay; actor: { userId: string; memberId: string } };

async function handle(request: Request, { params }: Context, asked: unknown, work: (scope: Scope) => Promise<unknown>): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const at = paramsSchema.safeParse(await params);
  const input = gymnastPauseSchema.safeParse(asked);
  if (!at.success || !input.success) return invalidInput("Di si se pausa o si vuelve.", "invalid-gymnast-pause");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: input.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await work({ organizationId: scope.organization.id, athleteId: at.data.athleteId, to: input.data.to, actor: { userId: user.id, memberId: scope.member.id } })));
  } catch (error) {
    return planError(error);
  }
}

// @auth-flexible route-guard-reason: getCurrentUser and resolveOwnerScope admit only an active member of this organization; the service checks again the role and the sites in its transaction. The change it tries is always rolled back.
export async function GET(request: Request, context: Context) {
  return handle(request, context, Object.fromEntries(new URL(request.url).searchParams), previewGymnastPause);
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; getCurrentUser and resolveOwnerScope admit only an active member of this organization, and the service checks again role, sites and plan in the transaction of the write.
export async function POST(request: Request, context: Context) {
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!key.success) return invalidInput("Falta la clave de envío.", "invalid-gymnast-pause");
  return handle(request, context, await request.json().catch(() => null), (scope) => changeGymnastPause({ ...scope, idempotencyKey: key.data }));
}
