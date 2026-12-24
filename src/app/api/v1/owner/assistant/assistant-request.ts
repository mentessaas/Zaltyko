/**
 * Shared by the routes of the assistant. In this order: the switch, the same
 * web, the session and a body cut at its limit. The academy and the site come
 * in the address, always, and are only believed once `resolveOwnerScope` finds
 * this person there. No answer repeats what was sent.
 */
import type { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { getCurrentUser } from "@/lib/auth/current-user";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { ASSISTANT_RATE_LIMIT, isAssistantOn } from "@/modules/assistant/domain/assistant";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/** A photo in base 64 and its envelope. */
const MAX_BODY_BYTES = 2_100_000;

/** Both are asked for: without them the first academy, or the first site, would be chosen for her. */
const addressSchema = z.object({
  organizationId: z.guid().transform((id) => id.toLowerCase()),
  /** «todas» is said, not left out. */
  locationId: z.union([z.guid().transform((id) => id.toLowerCase()), z.literal("todas").transform(() => null)]),
});

export type AssistantCaller = { userId: string; organizationId: string; locationId: string | null };

class LimitReached extends Error {
  constructor(readonly response: NextResponse) {
    super("limit");
  }
}

function noStore(response: NextResponse): NextResponse {
  response.headers.set("cache-control", "private, no-store");
  return response;
}

const problem = (status: number, title: string, detail: string, type: string) =>
  noStore(problemResponse({ status, title, detail, type }));

/**
 * Per person and academy. The key does not carry «:tenant:», the mark that lets
 * calls through when the counter is down: here, without a counter there is no call.
 */
export async function admit(scope: OwnerScope, userId: string): Promise<void> {
  const limit = await rateLimit({ identifier: `assistant:${scope.organization.id}:${userId}`, ...ASSISTANT_RATE_LIMIT });
  if (!limit.success) throw new LimitReached(noStore(rateLimitExceededResponse(limit)));
}

export async function withAssistant(
  request: Request,
  work: (caller: AssistantCaller) => Promise<NextResponse>
): Promise<NextResponse> {
  if (!isAssistantOn()) {
    return problem(503, "No disponible", "El ayudante todavía no está disponible.", "feature-not-available");
  }
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return problem(403, "Origen no válido", "La solicitud debe proceder de la misma web.", "invalid-origin");
  }
  try {
    const user = await getCurrentUser(request);
    if (!user) return problem(401, "Autenticación requerida", "Inicia sesión para usar el ayudante.", "authentication-required");
    const params = new URL(request.url).searchParams;
    const address = addressSchema.parse({ organizationId: params.get("organizationId"), locationId: params.get("locationId") });
    return noStore(await work({ userId: user.id, ...address }));
  } catch (error) {
    if (error instanceof LimitReached) return error.response;
    if (error instanceof OperationalError) return noStore(operationalProblem(error));
    if (error instanceof ZodError) return problem(400, "Datos no válidos", "Revisa lo que has escrito.", "invalid-assistant-request");
    // Closed: the error could carry what she wrote.
    return problem(503, "No disponible", "El ayudante no contesta ahora. Puedes seguir a mano.", "assistant-unavailable");
  }
}

export async function readBody(request: Request): Promise<unknown> {
  const refuse = () => new OperationalError("INVALID_RELATION", "Es demasiado largo. Envíalo en varias veces.", 413);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw refuse();
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw refuse();
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new OperationalError("INVALID_RELATION", "Revisa lo que has escrito.", 400);
  }
}
