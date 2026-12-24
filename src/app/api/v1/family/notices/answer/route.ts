import { apiSuccess } from "@/lib/api-response";
import { answerNotice } from "@/modules/family-answers/application/family-answers";
import {
  FAMILY_PORTAL_WRITE_LIMIT,
  readJson,
  withFamilyUser,
} from "@/app/api/v1/family-access-route-helpers";

/** Yes or no to what the club asked, for one gymnast. */
// @auth-flexible route-guard-reason: withFamilyUser checks the flag, same origin, the session user (getCurrentUser) and a per-account limit; the service finds the question only through the SQL guards bound to that user (recipient of the notice who may see the gymnast), so anything else answers 404.
export async function POST(request: Request) {
  return withFamilyUser(request, { mutation: true, limit: FAMILY_PORTAL_WRITE_LIMIT }, async (userId) =>
    apiSuccess(await answerNotice({ userId, body: await readJson(request) }))
  );
}
