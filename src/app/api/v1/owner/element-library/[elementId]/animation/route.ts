import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/current-user";
import { getCatalogElement } from "@/modules/element-library/application/element-library-service";
import { ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG } from "@/modules/element-library/animation/config";
import { loadElementAnimation } from "@/modules/element-library/animation/load";
import { catalogElementQuerySchema } from "@/modules/element-library/domain/library-requests";

import {
  apiSuccess,
  invalidInput,
  libraryUnauthenticated,
  noStore,
  progressError,
  resolveLibraryActor,
} from "@/app/api/v1/owner/element-library-http";

const paramsSchema = z.object({ elementId: z.guid() }).strict();

// @auth-flexible route-guard-reason: cookie session read; the existing library scope admits only authorized academy staff; getCatalogElement rechecks membership, role, site and element visibility before the animation file is loaded.
export async function GET(request: Request, context: { params: Promise<{ elementId: string }> }) {
  if (process.env[ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG] !== "true") {
    return noStore(invalidInput("La animación no está disponible.", "element-animation-unavailable"));
  }
  const user = await getCurrentUser(request);
  if (!user) return libraryUnauthenticated();
  const params = paramsSchema.safeParse(await context.params);
  const query = catalogElementQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!params.success || !query.success) {
    return invalidInput("Indica la academia, la sede y el elemento.", "invalid-element-animation-query");
  }
  try {
    const resolved = await resolveLibraryActor(request, {
      userId: user.id,
      organizationId: query.data.organizationId,
      locationId: query.data.locationId,
    });
    if ("response" in resolved) return resolved.response;
    const card = await getCatalogElement({ actor: resolved.actor, elementId: params.data.elementId, query: query.data });
    const animation = await loadElementAnimation({ editionCode: card.edition.code, elementKey: card.elementKey });
    if (animation === "unavailable") return invalidInput("La animación no está disponible.", "element-animation-unavailable");
    // Most elements have no animation yet: answer 200 with no data so the browser logs no error.
    return noStore(apiSuccess(animation));
  } catch (error) {
    return progressError(error);
  }
}
