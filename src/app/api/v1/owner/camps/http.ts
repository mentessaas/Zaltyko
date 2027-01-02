import { after } from "next/server";
import type { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { apiCreated, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { deliverCampMails } from "@/modules/camps/application/rounds";
import { resolveOwnerScope, type OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

const LIMIT = { limit: 60, window: 60 };

/** What the three routes of the camps do the same: signed in, from this web, understood, of this club and not too often. The service asks who runs it. */
export async function campCommand<Body extends { organizationId: string }>(
  request: Request,
  schema: z.ZodType<Body>,
  work: (input: { scope: OwnerScope; userId: string; body: Body }) => Promise<{ id?: string; tell?: readonly string[] }>
) {
  const user = await getCurrentUser(request);
  if (!user) return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = schema.safeParse(await request.json().catch(() => null));
  // What is ours to say, and not the words of the library.
  if (!body.success) return invalidInput(body.error.issues.find(({ code }) => code === "custom")?.message ?? "Revisa los datos del campus.", "invalid-camp");
  try {
    const scope = await resolveOwnerScope({ userId: user.id, organizationId: body.data.organizationId });
    const limit = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id), ...LIMIT });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    const { id, tell = [] } = await work({ scope, userId: user.id, body: body.data });
    if (tell.length) after(() => deliverCampMails(tell));
    return noStore(id ? apiCreated({ id }) : apiSuccess({ told: tell.length }));
  } catch (error) {
    return planError(error);
  }
}
