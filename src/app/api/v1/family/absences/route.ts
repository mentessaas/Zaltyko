import { apiError, apiSuccess } from "@/lib/api-response";
import { isFamilyAbsenceOn, setFamilyAbsence } from "@/modules/attendance/application/family-absence";
import { announceAbsences } from "@/modules/user-notices/application/club-notices";
import {
  FAMILY_PORTAL_WRITE_LIMIT,
  familyNoStore,
  readJson,
  withFamilyUser,
} from "@/app/api/v1/family-access-route-helpers";

/** "Hoy no va", and taking it back. */
// @auth-flexible route-guard-reason: withFamilyUser checks the flag, same origin, the session user (getCurrentUser) and a per-account limit; the service finds the class only through the SQL guard bound to that user, so another family's gymnast or class answers 404.
export async function POST(request: Request) {
  if (!isFamilyAbsenceOn()) {
    return familyNoStore(apiError("FEATURE_NOT_AVAILABLE", "Todavía no se puede avisar desde aquí. Díselo a tu club.", 503));
  }
  return withFamilyUser(request, { mutation: true, limit: FAMILY_PORTAL_WRITE_LIMIT }, async (userId) => {
    const { absent, changed, organizationId, sessionId } = await setFamilyAbsence({ userId, body: await readJson(request) });
    if (changed) await announceAbsences({ organizationId, sessionId, change: absent ? "told" : "withdrawn" });
    return apiSuccess({ absent });
  });
}
