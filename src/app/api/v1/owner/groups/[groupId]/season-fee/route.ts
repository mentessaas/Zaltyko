import type { NextResponse } from "next/server";
import { z } from "zod";

import { saveSeasonFee, saveSeasonFeeSchema } from "@/modules/season-fees/application/season-fees";

import { answer } from "../../../extra-charges/http";

/** Whether a group pays by the month or its course in instalments. It charges nobody. */
// @auth-flexible route-guard-reason: same-origin cookie mutation; resolveOwnerScope admits only an active member of this organization, and saveSeasonFee checks again in its transaction that the group is of the same organization and that she is its owner or administrator with that site.
export async function PUT(request: Request, context: { params: Promise<{ groupId: string }> }): Promise<NextResponse> {
  const groupId = z.guid().safeParse((await context.params).groupId);
  return answer(request, (body) => {
    const asked = saveSeasonFeeSchema.safeParse(body);
    if (!asked.success || !groupId.success) return null;
    return { ...asked.data, locationId: null, work: async ({ organizationId, actor }) => { await saveSeasonFee({ ...asked.data, organizationId, groupId: groupId.data, actor }); return { saved: true }; } };
  }, "Revisa los plazos: van uno detrás de otro y dentro del curso.");
}
