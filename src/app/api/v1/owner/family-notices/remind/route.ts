import { apiSuccess } from "@/lib/api-response";
import { remindFamilies } from "@/modules/family-access/application/family-notices";
import { FAMILY_OWNER_COMMAND_LIMIT, withFamilyManager } from "@/app/api/v1/family-access-route-helpers";

/** Asks again whoever has not answered. Once a day at most. */
// @auth-flexible route-guard-reason: withFamilyManager checks the flag, same origin and the session user (getCurrentUser) and resolves the member with resolveOwnerScope; the service repeats owner/admin/manager with access to the site of the notice inside its transaction.
export async function POST(request: Request) {
  return withFamilyManager(request, { mutation: true, limit: FAMILY_OWNER_COMMAND_LIMIT }, async (actor, body) =>
    apiSuccess(await remindFamilies({ actor, command: body }))
  );
}
