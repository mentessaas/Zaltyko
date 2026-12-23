import { apiSuccess } from "@/lib/api-response";
import { previewGroupMonthlyFee, setGroupMonthlyFee } from "@/modules/groups/application/group-monthly-fee-service";
import { monthlyFeePreviewSchema, monthlyFeeRequestSchema } from "@/modules/groups/domain/group-monthly-fee";

import { handleGroupClassRead, handleGroupClassWrite, invalid } from "../group-class-request";

type Context = { params: Promise<{ groupId: string }> };

// @auth-flexible route-guard-reason: handleGroupClassRead requires a session, resolves the active owner/admin/manager scope and applies the rate limit; the service allows only owner/admin and rechecks the group's site inside its transaction. The change it tries is always rolled back.
export async function GET(request: Request, context: Context) {
  return handleGroupClassRead(request, context, async (scope) => {
    const query = monthlyFeePreviewSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return invalid("Escribe una cuota mensual mayor que cero.");
    return apiSuccess(await previewGroupMonthlyFee({ ...scope, amountCents: query.data.amountCents }));
  });
}

// @auth-flexible route-guard-reason: handleGroupClassWrite requires a session and the same origin, derives the actor from the session and applies the rate limit; the service allows only owner/admin and rechecks site, plan and academy in the same transaction as the write.
export async function PUT(request: Request, context: Context) {
  return handleGroupClassWrite(request, context, monthlyFeeRequestSchema, async (scope, body) =>
    apiSuccess(await setGroupMonthlyFee({ ...scope, amountCents: body.amountCents }))
  );
}
