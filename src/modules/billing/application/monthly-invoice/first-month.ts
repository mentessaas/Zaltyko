/**
 * The month a gymnast joins a class (ADR-0034). An active enrollment that
 * starts after day 1 does not stop the family's invoice: it stays out of the
 * lines and the quote lists it as counting from the first full month.
 */
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";

import type { MonthlyInvoiceOptionsInput, PeriodBounds } from "./inputs";
import type { CountingFromNextMonth } from "./quote-model";
import type { FamilyMemberRow, QuoteEnrollmentRow } from "./quote-reads";

/** The month after the invoiced one. */
function nextMonth(bounds: PeriodBounds): PeriodBounds {
  const [year, month] = bounds.start.split("-").map(Number) as [number, number];
  const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
  return { start: iso(Date.UTC(year, month, 1)), end: iso(Date.UTC(year, month + 1, 0)) };
}

const lastsAllMonth = (from: string, to: string | null, month: PeriodBounds) =>
  from <= month.start && (to === null || to >= month.end);

/**
 * Athletes who were in a class on day 1 and left it, or paused it, during the
 * month, at any site. With no other class to invoice, a new class is a change
 * of class and not a new start: leaving her out would give away the month.
 */
async function readAthletesWhoChangedClass(
  tx: TransactionClient,
  input: Pick<MonthlyInvoiceOptionsInput, "organizationId">,
  bounds: PeriodBounds,
  athleteIds: readonly string[]
): Promise<ReadonlySet<string>> {
  const result = await tx.execute(sql`
    select distinct enrollment.athlete_id::text as id
    from zaltyko.enrollments as enrollment
    where enrollment.organization_id = ${input.organizationId}::uuid
      and enrollment.athlete_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(athleteIds)}::jsonb))
      and enrollment.starts_on <= ${bounds.start}::date
      and (
        (enrollment.status in ('completed', 'cancelled') and enrollment.ends_on > ${bounds.start}::date)
        or (
          enrollment.status = 'paused'
          and exists (
            select 1 from zaltyko.enrollment_pauses as pause
            where pause.organization_id = enrollment.organization_id
              and pause.enrollment_id = enrollment.id
              and pause.ends_on is null
              and pause.starts_on > ${bounds.start}::date
          )
        )
      )
  `);
  return new Set(result.rows.map((row) => String(row.id)));
}

/**
 * Enrollments of the quote that start to count next month, by id. Next month
 * has to be a full one for the enrollment, its class and her only family;
 * otherwise the enrollment keeps today's blocking reasons.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export async function readCountingFromNextMonth(
  tx: TransactionClient,
  input: MonthlyInvoiceOptionsInput,
  bounds: PeriodBounds,
  enrollmentRows: readonly QuoteEnrollmentRow[],
  memberRows: readonly FamilyMemberRow[]
): Promise<ReadonlyMap<string, CountingFromNextMonth>> {
  const month = nextMonth(bounds);
  const familiesByAthlete = new Map<string, FamilyMemberRow[]>();
  for (const row of memberRows) {
    familiesByAthlete.set(row.athleteId, [...(familiesByAthlete.get(row.athleteId) ?? []), row]);
  }
  const startsNow = (row: QuoteEnrollmentRow) => {
    const [family, ...others] = familiesByAthlete.get(row.athleteId) ?? [];
    return (
      row.status === "active" &&
      row.startsOn > bounds.start &&
      lastsAllMonth(row.startsOn, row.endsOn, month) &&
      lastsAllMonth(row.classEffectiveFrom, row.classEffectiveTo, month) &&
      family !== undefined &&
      others.length === 0 &&
      family.familyIsActive &&
      lastsAllMonth(family.startsOn, family.endsOn, month)
    );
  };

  const starting = enrollmentRows.filter(startsNow);
  if (starting.length === 0) return new Map();
  const startingIds = new Set(starting.map((row) => row.enrollmentId));
  const withAnotherClass = new Set(
    enrollmentRows
      .filter((row) => row.status === "active" && !startingIds.has(row.enrollmentId))
      .map((row) => row.athleteId)
  );
  const onlyNew = [...new Set(starting.map((row) => row.athleteId))].filter((id) => !withAnotherClass.has(id));
  const changedClass = onlyNew.length
    ? await readAthletesWhoChangedClass(tx, input, bounds, onlyNew)
    : new Set<string>();

  return new Map(
    starting
      .filter((row) => !changedClass.has(row.athleteId))
      .map((row) => [
        row.enrollmentId,
        {
          enrollmentId: row.enrollmentId,
          athleteId: row.athleteId,
          athleteName: row.athleteName,
          className: row.className,
          startsOn: row.startsOn,
          countsFrom: month.start,
        },
      ])
  );
}
