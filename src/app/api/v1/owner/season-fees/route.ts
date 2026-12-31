import type { NextResponse } from "next/server";

import { prepareSeason, prepareSeasonSchema } from "@/modules/season-fees/application/season-fees";

import { answer, keySchema } from "../extra-charges/http";

/** Writes down an instalment of the course for some gymnasts of a group. It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and prepareSeason checks again in its transaction that she is its owner or administrator with that site, and works out who owes what.
export async function POST(request: Request): Promise<NextResponse> {
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  return answer(request, (body) => {
    const asked = prepareSeasonSchema.safeParse(body);
    if (!asked.success || !key.success) return null;
    return { ...asked.data, work: (who) => prepareSeason({ ...asked.data, ...who, idempotencyKey: key.data }) };
  }, "Recarga la página y vuelve a intentarlo.");
}
