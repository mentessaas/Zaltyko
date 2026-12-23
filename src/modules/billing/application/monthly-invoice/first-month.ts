/**
 * The month a gymnast joins a class (ADR-0034). An active enrollment that
 * starts after day 1 does not stop the family's invoice: it stays out of the
 * lines and the quote lists it as counting from the first full month. If she
 * was already paying and changed class, class-change.ts finds her usual fee.
 */
import type { TransactionClient } from "@/lib/db-transactions";

import { readClassChanges } from "./class-change";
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
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type FirstMonth = {
  /** Enrollments that start to count next month, by id. */
  countingFromNextMonth: ReadonlyMap<string, CountingFromNextMonth>;
  /** Classes whose fee is still hers this month, to quote with the others. */
  leftClasses: readonly QuoteEnrollmentRow[];
  /** Why a new enrollment stops the invoice although it is new, by id. */
  doubts: ReadonlyMap<string, string>;
};

/**
 * What the new enrollments of the month mean for the quote. Next month has to
 * be a full one for the enrollment, its class and her only family; otherwise
 * the enrollment keeps today's blocking reasons.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export async function readFirstMonth(
  tx: TransactionClient,
  input: MonthlyInvoiceOptionsInput,
  bounds: PeriodBounds,
  enrollmentRows: readonly QuoteEnrollmentRow[],
  memberRows: readonly FamilyMemberRow[]
): Promise<FirstMonth> {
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
  const startingIds = new Set(starting.map((row) => row.enrollmentId));
  const withAnotherClass = new Set(
    enrollmentRows
      .filter((row) => row.status === "active" && !startingIds.has(row.enrollmentId))
      .map((row) => row.athleteId)
  );
  const { leftClasses, doubts } = await readClassChanges(
    tx,
    input,
    bounds,
    monthFrom(bounds, -1).start,
    starting
      .filter((row) => !withAnotherClass.has(row.athleteId))
      .map((row) => ({ row, familyId: familiesByAthlete.get(row.athleteId)![0]!.familyId }))
  );

  return {
    countingFromNextMonth: new Map(
      starting
        .filter((row) => !doubts.has(row.athleteId))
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
    ),
    leftClasses,
    doubts: new Map(
      starting.flatMap((row) => {
        const doubt = doubts.get(row.athleteId);
        return doubt ? [[row.enrollmentId, doubt] as const] : [];
      })
    ),
  };
}
