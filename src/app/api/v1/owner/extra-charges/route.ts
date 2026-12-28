import type { NextResponse } from "next/server";

import { prepareExtraCharges, prepareExtraSchema, undoExtraCharges, undoExtraSchema } from "@/modules/extra-charges/application/extra-charges";

import { answer, keySchema } from "./http";

/** Writes down what each family owes for an enrolment, a licence, a competition… It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and prepareExtraCharges checks again in its transaction that she is its owner or administrator with each site and that every gymnast and payer is of the same organization.
export async function POST(request: Request): Promise<NextResponse> {
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  return answer(request, (body) => {
    const asked = prepareExtraSchema.safeParse(body);
    if (!asked.success || !key.success) return null;
    return { ...asked.data, work: (who) => prepareExtraCharges({ ...asked.data, ...who, idempotencyKey: key.data }) };
  }, "Revisa el nombre, el precio y la fecha.");
}

/** Takes back what was prepared by mistake and nobody has paid. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and undoExtraCharges checks again in its transaction that she is its owner or administrator with each site.
export async function DELETE(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = undoExtraSchema.safeParse(body);
    return asked.success ? { ...asked.data, work: (who) => undoExtraCharges({ ...asked.data, ...who }) } : null;
  }, "Recarga la página y vuelve a intentarlo.");
}
