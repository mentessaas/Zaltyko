import { db } from "@/db";
import { ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG } from "@/modules/element-library/animation/config";
import {
  isElementLibraryAvailableForPage,
  listPublishedCatalogDisciplines,
} from "@/modules/element-library/application/element-library-service";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import { fromSessionPlanDiscipline } from "@/modules/shared/domain/discipline-keys";

/** The disciplines with something to show, first the ones she coaches. Empty if the library is off. */
export async function libraryFor(coached: readonly string[]): Promise<{ library: CatalogDiscipline[]; animations: boolean }> {
  const animations = process.env[ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG] === "true";
  if (!(await isElementLibraryAvailableForPage(db))) return { library: [], animations };
  const hers = new Set(coached.map(fromSessionPlanDiscipline));
  const published = await listPublishedCatalogDisciplines(db);
  return { library: [...published].sort((one, other) => Number(hers.has(other)) - Number(hers.has(one))), animations };
}
