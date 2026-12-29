/** The library of the demo, answered in the browser, and what can be tried in its new screens. The texts are ours. */
import { CATALOG_APPARATUS_BY_DISCIPLINE, elementAttributionText, type CatalogApparatus, type CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { PersonCatalogResult, PersonElementCard, PersonElementSummary } from "@/modules/element-library/application/person-reads";

import { GROUPS, groupId, id } from "./demo-club";
import ELEMENTS from "./demo-elements.json";
import type { DemoApiResponder } from "./demo-guard";

export const DEMO_DISCIPLINES: readonly CatalogDiscipline[] = ["artistic_female", "rhythmic"];
const EDITIONS = {
  "fig-wag-2025-2028": {
    id: id(59001), code: "fig-wag-2025-2028", discipline: "artistic_female" as CatalogDiscipline, title: "Código de Puntuación de Gimnasia Artística Femenina 2025-2028", cycleStart: 2025, cycleEnd: 2028,
    coverDate: "2026-10-14", documentUrl: "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20WAG%20COP%202025-2028.pdf",
  },
  "fig-rg-2025-2028": {
    id: id(59002), code: "fig-rg-2025-2028", discipline: "rhythmic" as CatalogDiscipline, title: "Código de Puntuación de Gimnasia Rítmica 2025-2028", cycleStart: 2025, cycleEnd: 2028, coverDate: "2025-02-06", documentUrl: "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20RG%20Code%20of%20Points%202025-2028%20-%20valid%20from%201st%20April%202025.pdf",
  },
};
const edition = (code: string) => {
  const one = EDITIONS[code as keyof typeof EDITIONS];
  return { ...one, attribution: elementAttributionText(one) };
};
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const summary = ({ id: its, elementKey, apparatus, group, valueLetter, valuePoints, figReference, name, shortName }: (typeof ELEMENTS)[number]): PersonElementSummary => ({
  id: its, elementKey, apparatus: apparatus as CatalogApparatus, group, valueLetter, valuePoints, figReference, name, shortName,
});

function catalogue(params: URLSearchParams): PersonCatalogResult {
  const discipline = params.get("discipline") as CatalogDiscipline;
  const apparatus = params.get("apparatus") ?? CATALOG_APPARATUS_BY_DISCIPLINE[discipline]?.[0];
  const q = plain(params.get("q") ?? "");
  const found = ELEMENTS.filter((one) => edition(one.edition).discipline === discipline && one.apparatus === apparatus && (!q || plain(`${one.name} ${one.figReference}`).includes(q)));
  return { edition: found[0] ? edition(found[0].edition) : null, elements: found.map(summary), truncated: false };
}
function card(asked: string): PersonElementCard | undefined {
  const one = ELEMENTS.find((element) => element.id === asked);
  if (!one) return undefined;
  const its = edition(one.edition);
  return { ...summary(one), discipline: its.discipline, description: one.description, localVocabulary: null, edition: its, attribution: its.attribution };
}
const LIBRARY = "/api/v1/owner/element-library";
export const demoLibraryResponders: readonly DemoApiResponder[] = [
  ({ pathname, searchParams }) => (pathname === LIBRARY ? { ok: true, data: catalogue(searchParams) } : undefined),
  ({ pathname }) => {
    const found = pathname.startsWith(`${LIBRARY}/`) ? card(pathname.slice(LIBRARY.length + 1)) : undefined;
    return found && { ok: true, data: found };
  },
];

/** It is marked on the screen and nowhere else. */
export const DEMO_MORE_PRACTICE: ReadonlyArray<readonly [string, unknown]> = [
  ["/api/v1/owner/business-week/marks", { ok: true, data: {} }],
  ...GROUPS.map(({ n }) => [`/api/v1/owner/groups/${groupId(n)}/season`, { ok: true, data: { revision: 2 } }] as const),
];
