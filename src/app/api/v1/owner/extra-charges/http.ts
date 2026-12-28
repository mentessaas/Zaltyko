import type { NextResponse } from "next/server";
import { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { type Sites, sitesOf } from "@/modules/extra-charges/application/extra-charges";
import { type OwnerScope, resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };
export const keySchema = z.string().trim().min(8).max(120);

/** What a command needs to know of who asks; for a reading, her scope. */
type Who = { organizationId: string; sites: Sites; actor: { userId: string; memberId: string } };
type Asked = { organizationId: string; locationId: string | null; work: (who: Who, scope: OwnerScope) => Promise<unknown> };

/** Session, this same site when it changes something, her club and her limit, in that order. */
export async function answer(request: Request, read: (body: unknown) => Asked | null, wrong: string): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const reading = request.method === "GET";
  const origin = reading ? null : sameOriginProblem(request);
  if (origin) return origin;
  const asked = read(reading ? Object.fromEntries(new URL(request.url).searchParams) : await request.json().catch(() => null));
  if (!asked) return invalidInput(wrong, "invalid-extra-charge");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: asked.organizationId, ...(asked.locationId ? { locationId: asked.locationId } : {}) });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(apiSuccess(await asked.work({ organizationId: scope.organization.id, sites: sitesOf(scope), actor: { userId: user.id, memberId: scope.member.id } }, scope)));
  } catch (error) {
    return planError(error);
  }
}
