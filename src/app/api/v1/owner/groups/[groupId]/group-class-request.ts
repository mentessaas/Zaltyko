/**
 * Shared request handling of the routes that unite groups and classes:
 * session, same origin for writes, Owner scope and rate limit, in that order.
 */
import { NextResponse } from "next/server";
import { z } from "zod";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getLimitForRoute,
  getVerifiedTenantRateLimitIdentifier,
  rateLimit,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { seesMoney } from "@/modules/owner-directory/application/access";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const paramsSchema = z.object({ groupId: z.guid() });
const idempotencyKeySchema = z.string().trim().min(8).max(150);

export type GroupClassScope = {
  organizationId: string;
  groupId: string;
  actor: { userId: string; memberId: string };
};

function noStore(response: NextResponse): NextResponse {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

export const invalid = (detail: string) =>
  noStore(problemResponse({ status: 400, title: "Faltan datos", detail, type: "invalid-group-class-request" }));

async function withScope(
  request: Request,
  input: { userId: string; organizationId: string; groupId: string },
  work: (scope: GroupClassScope, money: boolean) => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    const scope = await resolveOwnerScope({ userId: input.userId, organizationId: input.organizationId });
    const limit = await rateLimit({
      identifier: getVerifiedTenantRateLimitIdentifier(request, scope.organization.id),
      ...getLimitForRoute(new URL(request.url).pathname),
    });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    return noStore(
      await work({
        organizationId: scope.organization.id,
        groupId: input.groupId,
        actor: { userId: input.userId, memberId: scope.member.id },
      }, seesMoney(scope))
    );
  } catch (error) {
    if (error instanceof OperationalError) return noStore(operationalProblem(error));
    throw error;
  }
}

const unauthenticated = () =>
  noStore(
    problemResponse({
      status: 401,
      title: "Autenticación requerida",
      detail: "Inicia sesión para gestionar las clases del grupo.",
      type: "authentication-required",
    })
  );

type Context = { params: Promise<{ groupId: string }> };

export async function handleGroupClassRead(
  request: Request,
  context: Context,
  /** `money`: whether who asks may read amounts. */
  work: (scope: GroupClassScope, money: boolean) => Promise<NextResponse>
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const params = paramsSchema.safeParse(await context.params);
  const organizationId = z.guid().safeParse(new URL(request.url).searchParams.get("organizationId"));
  if (!params.success || !organizationId.success) return invalid("Indica la academia y un grupo válido.");
  return withScope(
    request,
    { userId: user.id, organizationId: organizationId.data, groupId: params.data.groupId },
    work
  );
}

export async function handleGroupClassWrite<T extends { organizationId: string }>(
  request: Request,
  context: Context,
  bodySchema: z.ZodType<T>,
  work: (scope: GroupClassScope & { idempotencyKey: string }, body: T, money: boolean) => Promise<NextResponse>
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  if (!hasSameOrigin(request)) {
    return noStore(
      problemResponse({
        status: 403,
        title: "Origen no válido",
        detail: "La solicitud debe proceder de la misma web.",
        type: "invalid-origin",
      })
    );
  }
  const params = paramsSchema.safeParse(await context.params);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  const key = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!params.success || !body.success || !key.success) {
    return invalid("Revisa el grupo, lo que has elegido y la clave de envío.");
  }
  return withScope(
    request,
    { userId: user.id, organizationId: body.data.organizationId, groupId: params.data.groupId },
    (scope, money) => work({ ...scope, idempotencyKey: key.data }, body.data, money)
  );
}
