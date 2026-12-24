import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  filterCatalogElements,
  isElementLibraryDescriptionsFlagOn,
  isElementVisibleToAcademies,
  type CatalogApparatus,
  type CatalogDiscipline,
} from "@/modules/element-library/domain/element-library";
import {
  CATALOG_SEARCH_LIMIT_DEFAULT,
  catalogFilterShape,
  type CatalogElementCard,
  type CatalogElementSummary,
  type EditionView,
} from "@/modules/element-library/domain/library-requests";
import {
  expandLocalSearchQuery,
  findLocalTerms,
  isLocalVocabularyFlagOn,
} from "@/modules/element-library/domain/local-vocabulary";

import { notFound } from "./access";
import { CATALOG_SCAN_MAX, compareElements, editionView, loadPublishedEdition, toPoints, type EditionRow } from "./catalog-reads";
import { localVocabularyForCountry } from "./local-vocabulary";
import { assertElementLibraryAvailable } from "./storage";
import { UUID_PATTERN } from "./values";

/**
 * The library for a person without a club (ADR-0036 §3). Reads only.
 *
 * It takes no academy at all: neither the query nor the answer has a place for
 * one, so the notes of a club cannot come out of here. Who may call it is
 * decided by who calls: `coach-account` asks for an open account first.
 */
export const personCatalogQuerySchema = z.object(catalogFilterShape).strict();

export type PersonElementSummary = Omit<CatalogElementSummary, "hasNote">;
export type PersonCatalogResult = { edition: EditionView | null; elements: PersonElementSummary[]; truncated: boolean };
export type PersonElementCard = Omit<CatalogElementCard, "note" | "readOnly">;

type ElementRow = {
  id: string;
  element_key: string;
  discipline: string;
  apparatus: string;
  element_group: string;
  value_letter: string | null;
  value_points: string | null;
  fig_reference: string | null;
  name: string;
  short_name: string;
};

const summary = (row: ElementRow): PersonElementSummary => ({
  id: row.id,
  elementKey: row.element_key,
  apparatus: row.apparatus as CatalogApparatus,
  group: row.element_group,
  valueLetter: row.value_letter,
  valuePoints: toPoints(row.value_points),
  figReference: row.fig_reference,
  name: row.name,
  shortName: row.short_name,
});

const vocabularyOf = (countryCode: string) =>
  isLocalVocabularyFlagOn() ? localVocabularyForCountry(countryCode) : null;

export async function searchElementsForPerson(input: { countryCode: string; query: unknown }): Promise<PersonCatalogResult> {
  const query = personCatalogQuerySchema.parse(input.query);
  const limit = query.limit ?? CATALOG_SEARCH_LIMIT_DEFAULT;
  return db.transaction(async (tx) => {
    await assertElementLibraryAvailable(tx);
    const edition = await loadPublishedEdition(tx, query.discipline);
    if (!edition) return { edition: null, elements: [], truncated: false };
    const found = await tx.execute(sql`
      select e.id, e.element_key, e.discipline, e.apparatus, e.element_group, e.value_letter,
        e.value_points::text as value_points, e.fig_reference, e.name, e.short_name
      from zaltyko.catalog_elements as e
      where e.edition_id = ${edition.id}::uuid
        and e.discipline = ${query.discipline}
        and e.review_status = 'reviewed'
        and e.withdrawn_at is null
        ${query.apparatus ? sql`and e.apparatus = ${query.apparatus}` : sql``}
        ${query.group ? sql`and e.element_group = ${query.group}` : sql``}
      limit ${CATALOG_SCAN_MAX}
    `);
    const vocabulary = query.q ? vocabularyOf(input.countryCode) : null;
    const matching = filterCatalogElements((found.rows as ElementRow[]).map(summary), {
      value: query.value,
      query: query.q,
      queryVariants: query.q ? expandLocalSearchQuery(query.q, vocabulary) : [],
    }).sort(compareElements);
    return { edition, elements: matching.slice(0, limit), truncated: matching.length > limit };
  });
}

type CardRow = ElementRow & {
  description: string;
  review_status: string;
  withdrawn_at: Date | string | null;
  edition_status: string;
} & { [Key in keyof EditionRow as `edition_${Key}`]: EditionRow[Key] };

export async function getElementForPerson(input: { countryCode: string; elementId: string }): Promise<PersonElementCard> {
  if (!UUID_PATTERN.test(input.elementId)) throw notFound("Elemento no encontrado");
  return db.transaction(async (tx) => {
    await assertElementLibraryAvailable(tx);
    const [row] = (
      await tx.execute(sql`
      select e.id, e.element_key, e.discipline, e.apparatus, e.element_group, e.value_letter,
        e.value_points::text as value_points, e.fig_reference, e.name, e.short_name, e.description,
        e.review_status, e.withdrawn_at,
        edition.id as edition_id, edition.code as edition_code, edition.discipline as edition_discipline,
        edition.title as edition_title, edition.cycle_start as edition_cycle_start,
        edition.cycle_end as edition_cycle_end, edition.cover_date::text as edition_cover_date,
        edition.document_url as edition_document_url, edition.status as edition_status
      from zaltyko.catalog_elements as e
      join zaltyko.catalog_element_editions as edition on edition.id = e.edition_id
      where e.id = ${input.elementId}::uuid
      limit 1
    `)
    ).rows as unknown as CardRow[];
    if (
      !row ||
      !isElementVisibleToAcademies(
        { reviewStatus: row.review_status, withdrawnAt: row.withdrawn_at },
        { status: row.edition_status }
      )
    ) {
      throw notFound("Elemento no encontrado");
    }
    const edition = editionView({
      id: row.edition_id,
      code: row.edition_code,
      discipline: row.edition_discipline,
      title: row.edition_title,
      cycle_start: row.edition_cycle_start,
      cycle_end: row.edition_cycle_end,
      cover_date: row.edition_cover_date,
      document_url: row.edition_document_url,
    });
    const description = isElementLibraryDescriptionsFlagOn() ? row.description : null;
    const vocabulary = vocabularyOf(input.countryCode);
    const terms = vocabulary ? findLocalTerms([row.name, row.short_name, description], vocabulary, row.apparatus) : [];
    return {
      ...summary(row),
      discipline: row.discipline as CatalogDiscipline,
      description,
      localVocabulary:
        vocabulary && terms.length ? { country: vocabulary.country, countryName: vocabulary.countryName, terms } : null,
      edition,
      attribution: edition.attribution,
    };
  });
}
