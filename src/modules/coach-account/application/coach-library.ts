import { db } from "@/db";
import { ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG } from "@/modules/element-library/animation/config";
import { loadElementAnimation } from "@/modules/element-library/animation/load";
import {
  getElementForPerson,
  searchElementsForPerson,
  type PersonCatalogResult,
  type PersonElementCard,
} from "@/modules/element-library/application/person-reads";

import { assertCoachAccountAvailable, requireCoachAccount } from "./coach-account";

/** The library, for whoever has an open account. The words of the gym are the ones of her country. */
async function countryOf(userId: string): Promise<string> {
  await assertCoachAccountAvailable(userId);
  return (await requireCoachAccount(db, userId)).countryCode;
}

export async function searchCoachLibrary(userId: string, query: unknown): Promise<PersonCatalogResult> {
  return searchElementsForPerson({ countryCode: await countryOf(userId), query });
}

export async function getCoachLibraryElement(userId: string, elementId: string): Promise<PersonElementCard> {
  return getElementForPerson({ countryCode: await countryOf(userId), elementId });
}

/** Null when there is none, which is what most elements have. */
export async function getCoachLibraryAnimation(userId: string, elementId: string) {
  if (process.env[ELEMENT_LIBRARY_ANIMATIONS_ENV_FLAG] !== "true") return null;
  const card = await getCoachLibraryElement(userId, elementId);
  const animation = await loadElementAnimation({ editionCode: card.edition.code, elementKey: card.elementKey });
  return animation === "unavailable" ? null : animation;
}
