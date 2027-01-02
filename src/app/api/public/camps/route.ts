import { after } from "next/server";

import { noStore, problem, publicError, readPublicJson } from "@/app/api/public/trial-bookings/http";
import { apiCreated } from "@/lib/api-response";
import { getAddressHashRateLimitIdentifier, getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { deliverCampMail } from "@/modules/camps/application/rounds";
import { createSignup, readPublicCamp } from "@/modules/camps/application/signups";
import { createSignupSchema } from "@/modules/camps/domain/camp";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const HOUR = 60 * 60;
const IP_LIMIT = { limit: 10, window: HOUR };
const ADDRESS_LIMIT = { limit: 5, window: HOUR };
/** For everybody together: high enough for a few not to close it to the rest. */
const CAMP_LIMIT = { limit: 300, window: HOUR };

// @auth-flexible route-guard-reason: public sign-up for a camp. No session or cookie is read; same-origin JSON under 8 KB with a strict schema and consent, limited by IP, by email hash and by the camp of its 128-bit token. It writes one row of that camp, which holds no place, never athletes nor families, and sends at most one email to the address given; the key of the place goes only there.
export async function POST(request: Request) {
  const read = await readPublicJson(request);
  if ("refused" in read) return read.refused;
  const { body } = read;
  // A robot that fills the hidden field gets an answer and nothing is kept.
  if (body && typeof body === "object" && typeof (body as { website?: unknown }).website === "string" && (body as { website: string }).website.trim()) return noStore(apiCreated({ sent: true }));
  const byIp = await rateLimit({ identifier: `camp-signups:${getClientIdentifier(request)}`, ...IP_LIMIT });
  if (!byIp.success) return noStore(rateLimitExceededResponse(byIp));
  const parsed = createSignupSchema.safeParse(body);
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map(({ path }) => String(path[0] ?? "")));
    return problem(400, "Revisa los datos", fields.has("privacyConsent") ? "Hace falta tu permiso para poder apuntar." : fields.has("contactEmail") ? "Revisa el correo." : fields.has("contactPhone") ? "Revisa el teléfono, o déjalo vacío." : "Revisa los datos y vuelve a intentarlo.", "invalid-camp-signup");
  }
  const byAddress = await rateLimit({ identifier: getAddressHashRateLimitIdentifier(parsed.data.contactEmail, "/api/public/camps"), ...ADDRESS_LIMIT });
  if (!byAddress.success) return noStore(rateLimitExceededResponse(byAddress));
  try {
    // Unknown, erased, of a club that is closed or with the switch off: the same answer. Only one that exists spends its limit.
    if (!(await readPublicCamp(parsed.data.campToken))) throw new OperationalError("NOT_FOUND", "Este campus ya no está.", 404);
    const byCamp = await rateLimit({ identifier: `camp-signups:camp:${parsed.data.campToken}`, ...CAMP_LIMIT });
    if (!byCamp.success) return noStore(rateLimitExceededResponse(byCamp));
    const { id, replayed } = await createSignup(parsed.data);
    if (!replayed) after(() => deliverCampMail(id));
    return noStore(apiCreated({ sent: true }));
  } catch (error) {
    return publicError(error);
  }
}
