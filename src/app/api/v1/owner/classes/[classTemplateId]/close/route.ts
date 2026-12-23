import type { NextResponse } from "next/server";
import { z } from "zod";

import {
  coachAssignmentError,
  invalidInput,
  readResponse,
  resolveManagementActor,
  sameOriginProblem,
  unauthenticated,
} from "@/app/api/v1/owner/coach-assignment-http";
import { getCurrentUser } from "@/lib/auth/current-user";
import { closeClass, previewClassClosing } from "@/modules/scheduling/application/class-closing-service";
import { classClosingSchema } from "@/modules/scheduling/domain/class-closing";

type Context = { params: Promise<{ classTemplateId: string }> };

const paramsSchema = z.object({ classTemplateId: z.guid() }).strict();
const keySchema = z.string().trim().min(8).max(150);
const invalid = () => invalidInput("Elige el último día de la clase.", "invalid-class-closing");

async function withActor(
  request: Request,
  input: { userId: string; organizationId: string },
  work: (actor: { userId: string; memberId: string }) => Promise<unknown>
): Promise<NextResponse> {
  try {
    const resolved = await resolveManagementActor(request, input);
    return "response" in resolved ? resolved.response : readResponse(await work(resolved.actor));
  } catch (error) {
    return coachAssignmentError(error);
  }
}

// @auth-flexible route-guard-reason: requires a session; resolveManagementActor admits only owner/admin/manager and applies the rate limit; the service rechecks the role and the site of the class inside its transaction. The change it tries is always rolled back.
export async function GET(request: Request, context: Context) {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const params = paramsSchema.safeParse(await context.params);
  const query = classClosingSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!params.success || !query.success) return invalid();
  return withActor(request, { userId: user.id, organizationId: query.data.organizationId }, (actor) =>
    previewClassClosing({ ...query.data, ...params.data, actor })
  );
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveManagementActor admits only owner/admin/manager and applies the rate limit; closeClass rechecks role, the site of the class and the plan's read-only mode inside the transaction, and replays by idempotency key.
export async function POST(request: Request, context: Context) {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const params = paramsSchema.safeParse(await context.params);
  const body = classClosingSchema.safeParse(await request.json().catch(() => null));
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!params.success || !body.success || !key.success) return invalid();
  return withActor(request, { userId: user.id, organizationId: body.data.organizationId }, (actor) =>
    closeClass({ ...body.data, ...params.data, idempotencyKey: key.data, actor })
  );
}
