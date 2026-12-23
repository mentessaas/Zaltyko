import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/current-user";
import { getCatalogElement } from "@/modules/element-library/application/element-library-service";
import { ELEMENT_LIBRARY_3D_ENV_FLAG } from "@/modules/element-library/animation3d/config";
import { elementAnimation3dSchema } from "@/modules/element-library/animation3d/types";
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
  if (process.env[ELEMENT_LIBRARY_3D_ENV_FLAG] !== "true") {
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
    const baseDir = path.resolve(process.cwd(), "src/modules/element-library/data");
    const animationPath = path.resolve(baseDir, card.edition.code, "animaciones3d", `${card.elementKey}.json`);
    if (!animationPath.startsWith(`${baseDir}${path.sep}`)) {
      return invalidInput("La animación no está disponible.", "element-animation-unavailable");
    }
    let fileData: unknown;
    try {
      fileData = JSON.parse(await readFile(animationPath, "utf8"));
    } catch (error) {
      if (error instanceof SyntaxError) {
        return noStore(invalidInput("La animación no está disponible.", "element-animation-unavailable"));
      }
      throw error;
    }
    const parsed = elementAnimation3dSchema.safeParse(fileData);
    if (!parsed.success || parsed.data.edition !== card.edition.code || parsed.data.elementKey !== card.elementKey) {
      return invalidInput("La animación no está disponible.", "element-animation-unavailable");
    }
    return noStore(apiSuccess(parsed.data));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return noStore(apiSuccess(null));
    }
    return progressError(error);
  }
}
