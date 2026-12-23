/**
 * One gymnast, one fee (ADR-0033): when every class she takes the whole month
 * carries the same plan, amount and currency, and the plan really covers at
 * least one of them, the others count as covered. Pure function over the rows
 * of the quote; it only lifts TARIFF_COVERAGE_INCOMPLETE, never another reason.
 */
import type { PeriodBounds } from "./inputs";
import type { PriceAssignmentRow, QuoteEnrollmentRow, TariffCoverageRow } from "./quote-reads";

type Dated = { startsOn: string; endsOn: string | null };
const lastsAllMonth = (row: Dated, bounds: PeriodBounds) =>
  row.startsOn <= bounds.start && (row.endsOn === null || row.endsOn >= bounds.end);

/**
 * Enrollments whose class the plan does not list but that her fee includes.
 * An enrollment that starts or ends inside the month is not looked at: it has
 * its own reason and does not change what the others cost.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export function enrollmentsCoveredByOwnFee(context: {
  bounds: PeriodBounds;
  enrollmentRows: readonly QuoteEnrollmentRow[];
  assignmentsByEnrollment: ReadonlyMap<string, readonly PriceAssignmentRow[]>;
  coverageByPlanTemplate: ReadonlyMap<string, readonly TariffCoverageRow[]>;
}): ReadonlySet<string> {
  const { bounds } = context;
  const byAthlete = new Map<string, { fees: Set<string>; uncovered: string[]; covered: number }>();
  for (const enrollment of context.enrollmentRows) {
    if (enrollment.status !== "active" || !lastsAllMonth(enrollment, bounds)) continue;
    const athlete = byAthlete.get(enrollment.athleteId) ?? { fees: new Set<string>(), uncovered: [], covered: 0 };
    byAthlete.set(enrollment.athleteId, athlete);
    const assignments = context.assignmentsByEnrollment.get(enrollment.enrollmentId) ?? [];
    const [fee] = assignments;
    if (!fee || assignments.length > 1 || !lastsAllMonth(fee, bounds)) {
      // No clear fee for the month: it never equals the others.
      athlete.fees.add(enrollment.enrollmentId);
      continue;
    }
    athlete.fees.add(JSON.stringify([fee.pricePlanId, fee.unitAmountCents, fee.currency]));
    const coverage = context.coverageByPlanTemplate.get(`${fee.pricePlanId}:${enrollment.classTemplateId}`);
    if (coverage?.some((row) => lastsAllMonth(row, bounds))) athlete.covered += 1;
    else athlete.uncovered.push(enrollment.enrollmentId);
  }
  return new Set(
    [...byAthlete.values()].flatMap((athlete) =>
      athlete.fees.size === 1 && athlete.covered > 0 ? athlete.uncovered : []
    )
  );
}
