import type { NextResponse } from "next/server";

import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const MAX_BODY_BYTES = 8 * 1024;

export function noStore(response: NextResponse): NextResponse {
  response.headers.set("cache-control", "private, no-store");
  return response;
}
export const problem = (status: number, title: string, detail: string, type: string) => noStore(problemResponse({ status, title, detail, type }));

/** What comes from a public page: of this same web, small and JSON, or the answer that says why not. */
export async function readPublicJson(request: Request): Promise<{ body: unknown } | { refused: NextResponse }> {
  if (!hasSameOrigin(request)) return { refused: problem(403, "Origen no válido", "Hazlo desde la página del club.", "invalid-origin") };
  const raw = Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES ? null : await request.text().catch(() => "");
  if (raw === null || new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return { refused: problem(413, "Demasiado grande", "No se ha podido leer.", "payload-too-large") };
  try {
    return { body: JSON.parse(raw) };
  } catch {
    return { body: null };
  }
}

export function publicError(error: unknown): NextResponse {
  if (error instanceof OperationalError) return noStore(operationalProblem(error));
  throw error;
}
