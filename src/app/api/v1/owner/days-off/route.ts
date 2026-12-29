import { apiSuccess } from "@/lib/api-response";
import { FAMILY_OWNER_COMMAND_LIMIT, withFamilyManager } from "@/app/api/v1/family-access-route-helpers";
import { changeDaysOff, lookDaysOff } from "@/modules/family-access/application/days-off";
import { daysOffCommandSchema, type DaysOffDone } from "@/modules/family-access/domain/days-off";
import { announceDaysOff } from "@/modules/user-notices/application/club-notices";

export const maxDuration = 60;

/** Days without class for a whole site: what they would cancel, closing them, and opening them again. */
// @auth-flexible route-guard-reason: withFamilyManager checks the flag, same origin and the session user (getCurrentUser) and resolves the member with resolveOwnerScope; the service repeats owner/admin/manager with access to every site inside the transaction.
export async function POST(request: Request) {
  return withFamilyManager(request, { mutation: true, limit: FAMILY_OWNER_COMMAND_LIMIT }, async (actor, body) => {
    const command = daysOffCommandSchema.parse(body);
    if (command.action === "look") return apiSuccess(await lookDaysOff({ actor, command }));
    const { noticeIds, sessionIds, ...done } = await changeDaysOff({
      actor,
      command,
      idempotencyKey: request.headers.get("idempotency-key") ?? "",
    });
    await announceDaysOff({ organizationId: command.organizationId, actorUserId: actor.userId, familyNoticeIds: noticeIds, sessionIds });
    return apiSuccess(done satisfies DaysOffDone);
  });
}
