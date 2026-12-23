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

/** The month `offset` months away from the invoiced one. */
function monthFrom(bounds: PeriodBounds, offset: number): PeriodBounds {
  const [year, month] = bounds.start.split("-").map(Number) as [number, number];
  const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
  return { start: iso(Date.UTC(year, month - 1 + offset, 1)), end: iso(Date.UTC(year, month + offset, 0)) };
}

const lastsAllMonth = (from: string, to: string | null, month: PeriodBounds) =>
  from <= month.start && (to === null || to >= month.end);

/**
 * Athletes who were already paying: a class with a fee, at any site, that they
 * attended last month or this one and then left, paused or were moved from,
 * and that site has not invoiced them this month (each site bills on its own). With no other class to invoice, a
 * new class is a change of class and not a new start: leaving them out would
 * give away their month. A place that was only requested or on trial, or a
 * class paused since before, is not paying.
 */
async function readAthletesAlreadyPaying(
  tx: TransactionClient,
  input: Pick<MonthlyInvoiceOptionsInput, "organizationId">,
  bounds: PeriodBounds,
  athleteIds: readonly string[]
): Promise<ReadonlySet<string>> {
  const result = await tx.execute(sql`
    select distinct previous.athlete_id::text as id
    from zaltyko.enrollments as previous
    cross join lateral (
      select coalesce(
        (
          select max(pause.starts_on) from zaltyko.enrollment_pauses as pause
          where pause.organization_id = previous.organization_id
            and pause.enrollment_id = previous.id
            and (pause.ends_on is null or pause.ends_on >= previous.ends_on)
        ),
        previous.ends_on,
        ${bounds.start}::date
      ) as last_day
    ) as attended
    where previous.organization_id = ${input.organizationId}::uuid
      and previous.athlete_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(athleteIds)}::jsonb))
      and previous.status in ('completed', 'cancelled', 'paused')
      and previous.starts_on <= ${bounds.start}::date
      and attended.last_day >= ${monthFrom(bounds, -1).start}::date
      -- Transferred while paused: the new enrollment is paused from its first day.
      and attended.last_day > previous.starts_on
      and (
        previous.price_plan_id is not null
        or exists (
          select 1 from zaltyko.enrollment_price_assignments as fee
          where fee.organization_id = previous.organization_id and fee.enrollment_id = previous.id
        )
      )
      and not exists (
        select 1 from zaltyko.enrollment_status_history as closing
        where closing.organization_id = previous.organization_id
          and closing.enrollment_id = previous.id
          and closing.to_status in ('completed', 'cancelled')
          and closing.from_status in ('pending', 'trial')
      )
      and not exists (
        select 1 from zaltyko.invoice_lines as line
        join zaltyko.invoices as invoice
          on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
        where line.organization_id = previous.organization_id
          and invoice.location_id = previous.location_id
          and line.line_type = 'monthly_fee'
          and line.service_period_start = ${bounds.start}::date
          and line.service_period_end = ${bounds.end}::date
          and (line.athlete_id = previous.athlete_id or line.enrollment_id = previous.id)
          and invoice.voided_at is null
          and invoice.status <> 'void'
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
  const month = monthFrom(bounds, 1);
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
  const alreadyPaying = onlyNew.length
    ? await readAthletesAlreadyPaying(tx, input, bounds, onlyNew)
    : new Set<string>();

  return new Map(
    starting
      .filter((row) => !alreadyPaying.has(row.athleteId))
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
