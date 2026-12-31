/**
 * Monthly quote (cotización): which families of a site can be invoiced for a
 * month, with their lines, blocking reasons and quote hash. The statement
 * order below is pinned by the characterization trace (OPTIONS_READS).
 */
import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { withoutSeasonPayers } from "@/modules/season-fees/application/agreed";
import { readSisterPercents } from "@/modules/sister-discount/application/sister-discount";
import { less } from "@/modules/sister-discount/domain/sister-discount";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";

import {
  addLineLessSiteInvoices,
  finalizeFamilyQuotes,
  indexExistingInvoices,
  indexInvoiceStatesByFamily,
} from "./blocking-reasons";
import { readFirstMonth } from "./first-month";
import {
  financialRoles,
  periodBounds,
  type MonthlyInvoiceOptionsInput,
} from "./inputs";
import { assembleQuoteFamilies } from "./quote-families";
import {
  readActiveLocation,
  readAthleteFamilyMemberships,
  readEnrollmentPriceAssignments,
  readExistingMonthlyInvoices,
  readFamilyPayers,
  readMonthlyPricePlans,
  readPeriodEnrollments,
  readReferenceOwners,
  readTariffCoverage,
} from "./quote-reads";
import {
  legacyMonthlyInvoiceReferenceKey,
  monthlyInvoiceReference,
} from "./reference";

/**
 * @internal Cotización dentro de una transacción ajena. Solo la usan
 * getMonthlyInvoiceOptions (lectura) e issueMonthlyInvoice (antes y después de
 * bloquear las filas cotizadas). Fuera de ahí no toma los bloqueos de la
 * emisión: el orden de bloqueos exige pasar por issueMonthlyInvoice. Importa
 * desde monthly-invoice-service.
 */
export async function buildMonthlyInvoiceOptions(
  tx: TransactionClient,
  input: MonthlyInvoiceOptionsInput
) {
  const bounds = periodBounds(input.servicePeriod);
  await assertOperationalAccess(tx, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    actor: input.actor,
    allowedRoles: financialRoles,
  });

  const location = await readActiveLocation(tx, input);
  const plans = await readMonthlyPricePlans(tx, input);
  // A group that pays its course in instalments has no fee of the month.
  const periodRows = await withoutSeasonPayers(tx, input.organizationId, input.servicePeriod, await readPeriodEnrollments(tx, input, bounds));

  const athleteIds = [...new Set(periodRows.map((row) => row.athleteId))];
  const memberRows = await readAthleteFamilyMemberships(
    tx,
    input,
    bounds,
    athleteIds
  );
  const firstMonth = isGroupClassEnrollmentEnabled()
    ? await readFirstMonth(tx, input, bounds, periodRows, memberRows)
    : undefined;
  const enrollmentRows = [...periodRows, ...(firstMonth?.leftClasses ?? [])];
  const enrollmentIds = enrollmentRows.map((row) => row.enrollmentId);
  const assignmentRows = await readEnrollmentPriceAssignments(
    tx,
    input,
    bounds,
    enrollmentIds
  );
  const coverageRows = await readTariffCoverage(
    tx,
    input,
    bounds,
    enrollmentRows,
    assignmentRows
  );

  const familyIds = [...new Set(memberRows.map((row) => row.familyId))];
  const payerRows = await readFamilyPayers(tx, input, bounds, familyIds);

  const { familyResults, unassignedEnrollments } = assembleQuoteFamilies({
    bounds,
    ownFeeCoversEveryClass: isGroupClassEnrollmentEnabled(),
    plans,
    enrollmentRows,
    memberRows,
    assignmentRows,
    coverageRows,
    payerRows,
    firstMonth,
  });

  // Before anything is added up: the total, its hash and what is issued are the price with the discount.
  const percents = await readSisterPercents(tx, input.organizationId, input.servicePeriod, familyIds);
  for (const line of familyResults.flatMap((family) => family.lines)) {
    const percentOff = percents.get(line.athleteId);
    if (!percentOff) continue;
    line.sister = { wholeCents: line.unitAmountCents, percentOff };
    line.unitAmountCents = less(line.unitAmountCents, percentOff);
  }

  const existingRows = await readExistingMonthlyInvoices(
    tx,
    input,
    bounds,
    familyIds
  );
  const { existingByFamily, existingInvoiceIds } =
    indexExistingInvoices(existingRows);

  // The ledger keeps invoices_reference_uq UNIQUE (organization_id, reference).
  // Look up the reference each family would get so the quote does not offer an
  // issuance that the insert would reject. The family's own invoice for this
  // site and period is already reported above and is ignored here.
  const referenceByFamily = new Map(
    familyIds.map((familyId) => [
      familyId,
      monthlyInvoiceReference({
        servicePeriod: input.servicePeriod,
        familyId,
        locationId: input.locationId,
      }),
    ])
  );
  // A monthly invoice issued before the site discriminator without a site and
  // without monthly_fee lines for the month is invisible to the read above.
  // Its pre-site reference still names the family and the month, so the same
  // lookup also asks for those references, without case. Better a false block
  // than a second invoice for the month.
  const familyByLegacyReference = new Map(
    familyIds.map((familyId): [string, string] => [
      legacyMonthlyInvoiceReferenceKey({
        servicePeriod: input.servicePeriod,
        familyId,
      }),
      familyId,
    ])
  );
  const referenceOwners = await readReferenceOwners(tx, input, [
    ...new Set([
      ...referenceByFamily.values(),
      ...familyByLegacyReference.keys(),
    ]),
  ]);
  // The unique index compares exactly, so a current reference is taken only by
  // the same string; a pre-site reference never equals one (different length).
  const takenReferences = new Set(
    referenceOwners
      .filter((row) => !existingInvoiceIds.has(row.invoiceId))
      .map((row) => row.reference)
  );
  // Without a site: found by its monthly_fee lines or by its pre-site
  // reference. A pre-site reference at a site belongs to that site: this
  // site's is handled below, and another site's is not this quote's.
  const siteLessByFamily = indexInvoiceStatesByFamily([
    ...existingRows.filter((row) => row.locationId === null),
    ...referenceOwners.flatMap((row) => {
      const familyId = familyByLegacyReference.get(
        row.reference.toLowerCase()
      );
      return familyId !== undefined && row.locationId === null
        ? [{ familyId, status: row.status, voidedAt: row.voidedAt }]
        : [];
    }),
  ]);
  // A pre-site reference held by an invoice of this site that the lines read
  // did not return: it has no monthly_fee lines for the month, yet its
  // reference names this family and month. It is reported like the family's
  // invoice for the site (PERIOD_ALREADY_INVOICED or INVOICE_VOIDED, with its id).
  const siteId = input.locationId.toLowerCase();
  addLineLessSiteInvoices(
    existingByFamily,
    existingInvoiceIds,
    referenceOwners.flatMap((row) => {
      const familyId = familyByLegacyReference.get(
        row.reference.toLowerCase()
      );
      return familyId !== undefined &&
        row.locationId?.toLowerCase() === siteId &&
        !existingInvoiceIds.has(row.invoiceId)
        ? [
            {
              familyId,
              invoiceId: row.invoiceId,
              locationId: row.locationId,
              status: row.status,
              voidedAt: row.voidedAt,
            },
          ]
        : [];
    })
  );

  finalizeFamilyQuotes(familyResults, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    servicePeriod: input.servicePeriod,
    existingByFamily,
    siteLessByFamily,
    referenceByFamily,
    takenReferences,
  });

  return {
    organizationId: input.organizationId,
    locationId: input.locationId,
    servicePeriod: input.servicePeriod,
    servicePeriodStart: bounds.start,
    servicePeriodEnd: bounds.end,
    timezone: location.timezone,
    pricingNote:
      "Una cuota mensual completa por gimnasta; las clases incluidas se declaran explícitamente. No se prorratea.",
    pricePlans: plans,
    families: familyResults.map((family) => ({
      ...family,
      totalAmountCents: family.blockingReasons.includes("CURRENCY_MISMATCH")
        ? null
        : family.totalAmountCents,
      lines: family.lines.map((line) => ({
        athleteId: line.athleteId,
        athleteName: line.athleteName,
        pricePlanId: line.pricePlanId,
        pricePlanName: line.pricePlanName,
        amountCents: line.unitAmountCents,
        ...(line.sister ? { sister: line.sister } : {}),
        currency: line.currency,
        coveredEnrollments: line.coveredEnrollments,
      })),
    })),
    unassignedEnrollments,
  };
}

export async function getMonthlyInvoiceOptions(
  input: MonthlyInvoiceOptionsInput
) {
  return db.transaction((tx) => buildMonthlyInvoiceOptions(tx, input));
}
