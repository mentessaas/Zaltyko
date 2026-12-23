/**
 * Groups the quoted enrollments by family and resolves one monthly line per
 * athlete (or a tariff conflict). Pure functions over the rows read by
 * quote-reads.ts; family order is the order of first appearance in the sorted
 * enrollments.
 */
import type { PeriodBounds } from "./inputs";
import { evaluateEnrollment } from "./blocking-reasons";
import { enrollmentsCoveredByOwnFee } from "./own-fee-coverage";
import type { QuoteFamily, QuoteLine } from "./quote-model";
import type {
  FamilyMemberRow,
  FamilyPayerRow,
  MonthlyPricePlanRow,
  PriceAssignmentRow,
  QuoteEnrollmentRow,
  TariffCoverageRow,
} from "./quote-reads";
import type { FirstMonth } from "./first-month";
import { isInvoiced } from "./quote-model";

/**
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type UnassignedEnrollment = {
  enrollmentId: string;
  athleteId: string;
  athleteName: string | null;
  status: string;
  blockingReasons: string[];
};

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const current = grouped.get(key) ?? [];
    current.push(row);
    grouped.set(key, current);
  }
  return grouped;
}

/**
 * One QuoteFamily per family with an enrollment in the period, plus the
 * enrollments of athletes without a family. Lines and conflicts are resolved
 * per athlete; totals, reasons and hashes are left to finalizeFamilyQuotes.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export function assembleQuoteFamilies(args: {
  bounds: PeriodBounds;
  /** One gymnast, one fee (own-fee-coverage.ts). Without it, as ADR-0026. */
  ownFeeCoversEveryClass?: boolean;
  plans: readonly MonthlyPricePlanRow[];
  enrollmentRows: readonly QuoteEnrollmentRow[];
  memberRows: readonly FamilyMemberRow[];
  assignmentRows: readonly PriceAssignmentRow[];
  coverageRows: readonly TariffCoverageRow[];
  payerRows: readonly FamilyPayerRow[];
  /** New classes of the month; its left classes are already among the rows. */
  firstMonth?: FirstMonth;
}): {
  familyResults: QuoteFamily[];
  unassignedEnrollments: UnassignedEnrollment[];
} {
  const planById = new Map(args.plans.map((plan) => [plan.id, plan]));
  const memberByAthlete = groupBy(args.memberRows, (row) => row.athleteId);
  const assignmentsByEnrollment = groupBy(
    args.assignmentRows,
    (row) => row.enrollmentId
  );
  const coverageByPlanTemplate = groupBy(
    args.coverageRows,
    (row) => `${row.pricePlanId}:${row.classTemplateId}`
  );
  const coveredByOwnFee = args.ownFeeCoversEveryClass
    ? enrollmentsCoveredByOwnFee({ ...args, assignmentsByEnrollment, coverageByPlanTemplate })
    : undefined;
  const payersByFamily = groupBy(args.payerRows, (row) => row.familyId);

  const familyMap = new Map<string, QuoteFamily>();
  const candidatesByFamily = new Map<string, QuoteLine[]>();
  const unassignedEnrollments: UnassignedEnrollment[] = [];

  for (const enrollment of args.enrollmentRows) {
    const memberships = memberByAthlete.get(enrollment.athleteId) ?? [];
    const { enrollmentReasons, assignedPrice, quoteLine } = evaluateEnrollment(
      enrollment,
      {
        bounds: args.bounds,
        memberships,
        overlapAssignments:
          assignmentsByEnrollment.get(enrollment.enrollmentId) ?? [],
        planById,
        coverageByPlanTemplate,
        coveredByOwnFee,
      }
    );

    const doubt = args.firstMonth?.doubts.get(enrollment.enrollmentId);
    if (doubt) enrollmentReasons.unshift(doubt);

    if (memberships.length === 0) {
      unassignedEnrollments.push({
        enrollmentId: enrollment.enrollmentId,
        athleteId: enrollment.athleteId,
        athleteName: enrollment.athleteName,
        status: enrollment.status,
        blockingReasons: enrollmentReasons,
      });
      continue;
    }

    for (const membership of memberships) {
      let family = familyMap.get(membership.familyId);
      if (!family) {
        family = {
          familyId: membership.familyId,
          athleteNames: [],
          payers: (payersByFamily.get(membership.familyId) ?? []).map(
            (payer) => ({
              familyPayerId: payer.familyPayerId,
              displayName: payer.displayName,
              isPrimary: payer.isPrimary,
            })
          ),
          enrollments: [],
          lines: [],
          conflicts: [],
          totalAmountCents: 0,
          currency: null,
          blockingReasons: [],
          canIssue: false,
          quoteHash: null,
          existingInvoiceId: null,
          existingInvoiceVoided: false,
        };
        familyMap.set(membership.familyId, family);
      }
      if (
        enrollment.athleteName &&
        !family.athleteNames.includes(enrollment.athleteName)
      ) {
        family.athleteNames.push(enrollment.athleteName);
      }
      const nextMonth = args.firstMonth?.countingFromNextMonth.get(enrollment.enrollmentId);
      if (nextMonth) {
        family.enrollments.push({
          enrollmentId: enrollment.enrollmentId,
          athleteId: enrollment.athleteId,
          athleteName: enrollment.athleteName,
          status: enrollment.status,
          billable: false,
          blockingReasons: [],
          assignedPrice,
        });
        (family.countingFromNextMonth ??= []).push(nextMonth);
        continue;
      }
      family.enrollments.push({
        enrollmentId: enrollment.enrollmentId,
        athleteId: enrollment.athleteId,
        athleteName: enrollment.athleteName,
        status: enrollment.left?.status ?? enrollment.status,
        ...(enrollment.left ? { leftOn: enrollment.left.on } : {}),
        billable:
          enrollment.status === "active" && enrollmentReasons.length === 0,
        blockingReasons: enrollmentReasons,
        assignedPrice,
      });
      if (
        enrollment.status === "active" &&
        quoteLine &&
        enrollmentReasons.length === 0
      ) {
        const candidates = candidatesByFamily.get(family.familyId) ?? [];
        candidates.push(quoteLine);
        candidatesByFamily.set(family.familyId, candidates);
      }
    }
  }

  const familyResults = [...familyMap.values()];
  for (const family of familyResults) {
    resolveAthleteLines(family, candidatesByFamily.get(family.familyId) ?? []);
    listChangedClasses(family);
  }
  return { familyResults, unassignedEnrollments };
}

/** Lines whose class she already left: the director sees them before issuing. */
function listChangedClasses(family: QuoteFamily) {
  const leftOn = new Map(
    family.enrollments.flatMap((item) => (item.leftOn ? [[item.enrollmentId, item.leftOn] as const] : []))
  );
  const changed = family.lines.flatMap((line) => {
    const leftClasses = line.coveredEnrollments.flatMap(({ enrollmentId, className }) => {
      const day = leftOn.get(enrollmentId);
      return day ? [{ enrollmentId, className, leftOn: day }] : [];
    });
    if (leftClasses.length === 0) return [];
    const { athleteId, athleteName, unitAmountCents: amountCents, currency } = line;
    const newClassNames = (family.countingFromNextMonth ?? [])
      .filter((item) => item.athleteId === athleteId)
      .map((item) => item.className);
    return [{ athleteId, athleteName, leftClasses, newClassNames, amountCents, currency }];
  });
  if (changed.length) family.changedClass = changed;
}

/**
 * One line per athlete when every active enrollment of the athlete that counts
 * this month is billable with the same plan, amount and currency; otherwise a
 * conflict (incomplete coverage or different tariffs) and no line.
 */
function resolveAthleteLines(family: QuoteFamily, candidates: QuoteLine[]) {
  const activeEnrollmentsByAthlete = new Map<
    string,
    QuoteFamily["enrollments"]
  >();
  const nextMonth = new Set(family.countingFromNextMonth?.map((item) => item.enrollmentId));
  for (const enrollment of family.enrollments) {
    if (!isInvoiced(enrollment) || nextMonth.has(enrollment.enrollmentId)) continue;
    const current = activeEnrollmentsByAthlete.get(enrollment.athleteId) ?? [];
    current.push(enrollment);
    activeEnrollmentsByAthlete.set(enrollment.athleteId, current);
  }

  for (const [athleteId, activeEnrollments] of activeEnrollmentsByAthlete) {
    const enrollmentIds = activeEnrollments
      .map((enrollment) => enrollment.enrollmentId)
      .sort();
    const athleteCandidates = candidates
      .filter((line) => line.athleteId === athleteId)
      .sort((left, right) =>
        left.coveredEnrollments[0].enrollmentId.localeCompare(
          right.coveredEnrollments[0].enrollmentId
        )
      );
    const incompleteCoverage = activeEnrollments.some((enrollment) =>
      enrollment.blockingReasons.includes("TARIFF_COVERAGE_INCOMPLETE")
    );
    if (incompleteCoverage) {
      family.conflicts.push({
        athleteId,
        code: "TARIFF_COVERAGE_INCOMPLETE",
        enrollmentIds,
      });
    }
    if (
      athleteCandidates.length !== enrollmentIds.length ||
      incompleteCoverage
    ) {
      continue;
    }

    const signatures = new Set(
      athleteCandidates.map((line) =>
        JSON.stringify({
          pricePlanId: line.pricePlanId,
          amountCents: line.unitAmountCents,
          currency: line.currency,
        })
      )
    );
    if (signatures.size > 1) {
      family.conflicts.push({
        athleteId,
        code: "ATHLETE_TARIFF_CONFLICT",
        enrollmentIds,
      });
      continue;
    }

    const [snapshot] = athleteCandidates;
    family.lines.push({
      ...snapshot,
      coveredEnrollments: athleteCandidates
        .flatMap((line) => line.coveredEnrollments)
        .sort((left, right) =>
          left.enrollmentId.localeCompare(right.enrollmentId)
        ),
    });
  }
  family.lines.sort((left, right) =>
    left.athleteId.localeCompare(right.athleteId)
  );
  family.conflicts.sort((left, right) =>
    left.athleteId.localeCompare(right.athleteId)
  );
}
