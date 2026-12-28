import type { NextResponse } from "next/server";

import { changeLicences, changeLicencesSchema, dropLicence, dropLicenceSchema, prepareLicences, prepareLicencesSchema } from "@/modules/licences/application/licences";

import { answer, keySchema } from "../extra-charges/http";

const AGAIN = "Recarga la página y vuelve a intentarlo.";

/** Writes down who needs a federation licence this year and what each family owes for it. It charges nobody and asks nothing of the federation. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and prepareLicences checks again in its transaction that she is its owner or administrator with every site and that everybody named is of the same organization.
export async function POST(request: Request): Promise<NextResponse> {
  const key = keySchema.max(100).safeParse(request.headers.get("idempotency-key") ?? "");
  return answer(request, (body) => {
    const asked = prepareLicencesSchema.safeParse(body);
    if (!asked.success || !key.success) return null;
    return { organizationId: asked.data.organizationId, locationId: null, work: ({ organizationId, actor }) => prepareLicences({ ...asked.data, organizationId, actor, idempotencyKey: key.data }) };
  }, "Revisa los tipos y los precios.");
}

/** Asked for, arrived, or what is missing. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and changeLicences checks again in its transaction that she is its owner or administrator with every site and that every licence is of the same organization.
export async function PATCH(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = changeLicencesSchema.safeParse(body);
    return asked.success ? { organizationId: asked.data.organizationId, locationId: null, work: ({ organizationId, actor }) => changeLicences({ ...asked.data, organizationId, actor }) } : null;
  }, AGAIN);
}

/** She does not need it after all: it goes with what her family owed, while nobody has paid it. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and dropLicence checks again in its transaction that she is its owner or administrator with every site.
export async function DELETE(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = dropLicenceSchema.safeParse(body);
    return asked.success ? { organizationId: asked.data.organizationId, locationId: null, work: ({ organizationId, actor }) => dropLicence({ ...asked.data, organizationId, actor }) } : null;
  }, AGAIN);
}
