import type { NextResponse } from "next/server";

import { tellFamilies, tellFamiliesSchema } from "@/modules/licences/application/licences";

import { answer } from "../../extra-charges/http";

/** Tells each family, in the portal, what is missing for the licence of its gymnasts. The text is written by the server. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and tellFamilies checks again in its transaction that she is its owner or administrator with every site; only the adults who may see each gymnast are told.
export async function POST(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = tellFamiliesSchema.safeParse(body);
    return asked.success ? { organizationId: asked.data.organizationId, locationId: null, work: ({ organizationId, actor }) => tellFamilies({ ...asked.data, organizationId, actor }) } : null;
  }, "Recarga la página y vuelve a intentarlo.");
}
