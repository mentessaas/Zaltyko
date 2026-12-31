import type { NextResponse } from "next/server";

import { saveSisterDiscount, saveSisterDiscountSchema } from "@/modules/sister-discount/application/save-sister-discount";

import { answer } from "../extra-charges/http";

/** What the sisters pay from now on. It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and saveSisterDiscount checks again in its transaction that she is its owner or administrator with every site and that each family is of the same organization.
export async function PUT(request: Request): Promise<NextResponse> {
  return answer(request, (body) => {
    const asked = saveSisterDiscountSchema.safeParse(body);
    if (!asked.success) return null;
    return { ...asked.data, locationId: null, work: async ({ organizationId, actor }) => { await saveSisterDiscount({ ...asked.data, organizationId, actor }); return { saved: true }; } };
  }, "Escribe los porcentajes entre 1 y 99.");
}
