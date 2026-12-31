import { after } from "next/server";

import { apiCreated } from "@/lib/api-response";
import { getAddressHashRateLimitIdentifier, getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { LINK_NOT_RECEIVING_MESSAGE, resolveAdmissionLink } from "@/modules/admissions/application/admission-requests";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { createBooking, unavailable } from "@/modules/trial-booking/application/bookings";
import { deliverBookingMail } from "@/modules/trial-booking/application/rounds";
import { isTrialBookingOffered } from "@/modules/trial-booking/application/storage";
import { createBookingSchema } from "@/modules/trial-booking/domain/booking";
import { announceTrialBooking } from "@/modules/user-notices/application/club-notices";

import { noStore, problem, publicError, readPublicJson } from "./http";

/** The same as the form that asks for a trial: by address of the network, by email (its hash) and by link. */
const HOUR = 60 * 60;
const IP_LIMIT = { limit: 10, window: HOUR };
const ADDRESS_LIMIT = { limit: 3, window: HOUR };
const LINK_LIMIT = { limit: 30, window: HOUR };

// @auth-flexible route-guard-reason: public booking of a trial for families. No session or cookie is read; same-origin JSON under 8 KB with a strict schema and consent, limited by IP, by email hash and by the enabled link resolved from its token. It writes one request and one booking of that academy, never athletes nor families, and sends at most one email to the address given, without any text they typed; the key of the booking goes only there, and no place is held until it is used.
export async function POST(request: Request) {
  const read = await readPublicJson(request);
  if ("refused" in read) return read.refused;
  const { body } = read;
  // A robot that fills the hidden field gets an answer and nothing is kept.
  if (body && typeof body === "object" && typeof (body as { website?: unknown }).website === "string" && (body as { website: string }).website.trim()) return noStore(apiCreated({ sent: true }));
  const byIp = await rateLimit({ identifier: `trial-bookings:${getClientIdentifier(request)}`, ...IP_LIMIT });
  if (!byIp.success) return noStore(rateLimitExceededResponse(byIp));
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map(({ path }) => String(path[0] ?? "")));
    return problem(400, "Revisa los datos", fields.has("privacyConsent") ? "Hace falta tu permiso para que el club pueda contestarte." : fields.has("contactEmail") ? "Revisa el correo." : fields.has("contactPhone") ? "Revisa el teléfono, o déjalo vacío." : "Falta algún dato o no se entiende.", "invalid-trial-booking");
  }
  const byAddress = await rateLimit({ identifier: getAddressHashRateLimitIdentifier(parsed.data.contactEmail, "/api/public/trial-bookings"), ...ADDRESS_LIMIT });
  if (!byAddress.success) return noStore(rateLimitExceededResponse(byAddress));
  try {
    if (!(await isTrialBookingOffered())) throw unavailable();
    // Unknown, off, taken back or of a club that receives nobody: the same answer.
    const link = await resolveAdmissionLink(parsed.data.linkToken);
    if (!link) throw new OperationalError("NOT_FOUND", LINK_NOT_RECEIVING_MESSAGE, 404);
    const byLink = await rateLimit({ identifier: `trial-requests:link:${link.linkId}`, ...LINK_LIMIT });
    if (!byLink.success) return noStore(rateLimitExceededResponse(byLink));
    const created = await createBooking(link.organizationId, parsed.data);
    if (!created.replayed) {
      after(async () => {
        await deliverBookingMail(created.bookingId);
        // The rest is told when somebody says that the email is theirs.
        if (created.state === "talk") await announceTrialBooking(created.requestId, created.state);
      });
    }
    return noStore(apiCreated({ sent: true }));
  } catch (error) {
    return publicError(error);
  }
}
