import { NextResponse } from "next/server";
import { z } from "zod";

import { problemResponse } from "@/app/api/v1/problem";
import { logger } from "@/lib/logger";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

export const dynamic = "force-dynamic";

/** Only what cannot carry data of a person: the kind of the failure and a page without its ids nor its question mark. */
const screenErrorSchema = z
  .object({
    kind: z.string().regex(/^[A-Za-z]{1,40}$/u),
    path: z.string().regex(/^\/[a-z0-9/_-]{0,119}$/iu),
    digest: z.string().regex(/^[A-Za-z0-9_@;-]{1,60}$/u).nullish(),
  })
  .strict();

/**
 * A screen that broke in somebody's browser. Whoever sees it may not be signed
 * in, so it is open: the middleware limits how often, and it only writes a line
 * in the log, which the watcher of the server reads.
 *
 * @route-auth public
 */
export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return problemResponse({ status: 403, title: "Acceso denegado", detail: "Esta petición no viene de Zaltyko.", type: "forbidden" });
  const parsed = screenErrorSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return problemResponse({ status: 400, title: "Petición no válida", detail: "No se ha entendido el aviso.", type: "invalid-request" });
  const { kind, path, digest } = parsed.data;
  logger.error(`Screen error: ${kind} in ${path}`, undefined, { digest: digest ?? undefined });
  return new NextResponse(null, { status: 204, headers: { "cache-control": "private, no-store" } });
}
