import { NextResponse } from "next/server";
import { z } from "zod";

import { countStep, STEPS } from "@/lib/gymnast-avatar/counts";
import { logger } from "@/lib/logger";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";

const MAX_BODY_BYTES = 64;
const LIMIT = { limit: 30, window: 60 * 60 };
const body = z.object({ step: z.enum(STEPS) }).strict();
const answer = (status: number) => new NextResponse(null, { status, headers: { "cache-control": "no-store" } });

// @auth-flexible route-guard-reason: public counter of /crea-tu-gimnasta. No session or cookie is read; it only accepts same-origin JSON of up to 64 bytes with one of three fixed words, is rate-limited by IP, and adds one to a daily total. Nothing about the person or her gymnast is accepted or stored.
export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return answer(403);
  const limited = await rateLimit({ identifier: `gimnasta:${getClientIdentifier(request)}`, ...LIMIT });
  if (!limited.success) return rateLimitExceededResponse(limited);
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY_BYTES) return answer(413);
  let value: unknown = null;
  try {
    value = JSON.parse(text);
  } catch {
    // Answered below, as anything that is not one of the three words.
  }
  const parsed = body.safeParse(value);
  if (!parsed.success) return answer(400);
  try {
    await countStep(parsed.data.step);
  } catch (error) {
    // A total that is not added is not a reason to bother a girl.
    logger.warn("The gymnast counter is not available", { error });
  }
  return answer(204);
}
