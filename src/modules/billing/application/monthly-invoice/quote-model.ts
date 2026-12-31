import { createHash } from "node:crypto";

/**
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type CoveredEnrollment = {
  enrollmentId: string;
  classTemplateId: string;
  className: string;
  assignmentId: string;
};

/**
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type QuoteLine = {
  athleteId: string;
  athleteName: string | null;
  pricePlanId: string;
  pricePlanName: string;
  unitAmountCents: number;
  /** Less for being a sister: her whole fee and the percentage. `unitAmountCents` has it taken off already. */
  sister?: { wholeCents: number; percentOff: number };
  currency: string;
  coveredEnrollments: CoveredEnrollment[];
};

/**
 * An enrollment that started inside the month. It has no line this month and
 * counts from `countsFrom`, the first day of its first full month (ADR-0034).
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type CountingFromNextMonth = {
  enrollmentId: string;
  athleteId: string;
  athleteName: string | null;
  className: string;
  startsOn: string;
  countsFrom: string;
};

/**
 * A gymnast who was already paying and changed class: the month has one line
 * with the fee of what she left, and the new classes count from the next one
 * (ADR-0034).
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type ChangedClass = {
  athleteId: string;
  athleteName: string | null;
  leftClasses: Array<{ enrollmentId: string; className: string; leftOn: string }>;
  newClassNames: string[];
  amountCents: number;
  currency: string;
};

/**
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type QuoteFamily = {
  familyId: string;
  athleteNames: string[];
  payers: Array<{
    familyPayerId: string;
    displayName: string | null;
    isPrimary: boolean;
  }>;
  enrollments: Array<{
    enrollmentId: string;
    athleteId: string;
    athleteName: string | null;
    status: string;
    /** Day she left it, when the month is invoiced by a class she is no longer in. */
    leftOn?: string;
    billable: boolean;
    blockingReasons: string[];
    assignedPrice: {
      assignmentId: string;
      pricePlanId: string;
      name: string;
      amountCents: number;
      currency: string;
      startsOn: string;
      endsOn: string | null;
    } | null;
  }>;
  lines: QuoteLine[];
  conflicts: Array<{
    athleteId: string;
    code: "ATHLETE_TARIFF_CONFLICT" | "TARIFF_COVERAGE_INCOMPLETE";
    enrollmentIds: string[];
  }>;
  totalAmountCents: number;
  currency: string | null;
  blockingReasons: string[];
  canIssue: boolean;
  quoteHash: string | null;
  existingInvoiceId: string | null;
  existingInvoiceVoided: boolean;
  /** Only when there is one: the director sees it before issuing. */
  countingFromNextMonth?: CountingFromNextMonth[];
  /** Only when there is one, as above. */
  changedClass?: ChangedClass[];
};

/**
 * Whether an enrollment has a say in the month: active, or left by a gymnast
 * who still pays the month by it (class-change.ts).
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export function isInvoiced(enrollment: QuoteFamily["enrollments"][number]): boolean {
  return enrollment.status === "active" || enrollment.leftOn !== undefined;
}

/**
 * A line as it enters the quote hash (quoted or recovered from a stored
 * invoice).
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type HashedMonthlyLine = {
  athleteId: string;
  pricePlanId: string | null;
  amountCents: number;
  currency: string;
  coveredEnrollments: CoveredEnrollment[];
};

function fingerprint(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function canonicalMonthlyLines(lines: HashedMonthlyLine[]) {
  return [...lines]
    .sort((left, right) => left.athleteId.localeCompare(right.athleteId))
    .map((line) => ({
      athleteId: line.athleteId,
      pricePlanId: line.pricePlanId,
      amountCents: line.amountCents,
      currency: line.currency,
      coveredEnrollments: [...line.coveredEnrollments]
        .sort((left, right) =>
          left.enrollmentId.localeCompare(right.enrollmentId)
        )
        .map((covered) => ({
          enrollmentId: covered.enrollmentId,
          classTemplateId: covered.classTemplateId,
          className: covered.className,
          assignmentId: covered.assignmentId,
        })),
    }));
}

/**
 * Hash that binds an issuance to the exact quote shown to the owner. The key
 * order and the sorts are part of the contract: replays recompute it from the
 * stored invoice, so any change here breaks idempotent replays of old invoices.
 * What the first month of a class adds enters only when there is something, so
 * every other quote keeps its hash; the issuance stores it in its marker for
 * the replay.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export function monthlyQuoteHash(input: {
  organizationId: string;
  locationId: string;
  familyId: string;
  servicePeriod: string;
  lines: HashedMonthlyLine[];
  conflicts: QuoteFamily["conflicts"];
  blockingReasons: string[];
  totalAmountCents: number;
  currency: string | null;
  firstMonth?: HashedFirstMonth;
}): string {
  return fingerprint({
    organizationId: input.organizationId,
    locationId: input.locationId,
    familyId: input.familyId,
    servicePeriod: input.servicePeriod,
    lines: canonicalMonthlyLines(input.lines),
    conflicts: [...input.conflicts]
      .sort((left, right) => left.athleteId.localeCompare(right.athleteId))
      .map((conflict) => ({
        athleteId: conflict.athleteId,
        code: conflict.code,
        enrollmentIds: [...conflict.enrollmentIds].sort(),
      })),
    blockingReasons: [...input.blockingReasons].sort(),
    totalAmountCents: input.totalAmountCents,
    currency: input.currency,
    ...input.firstMonth,
  });
}

/**
 * What the hash, the issuance marker and the audit entry keep of the first
 * month of a class: ids and days, no names.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export type HashedFirstMonth = {
  countingFromNextMonth?: Array<{ enrollmentId: string; startsOn: string }>;
  changedClass?: Array<{ enrollmentId: string; leftOn: string }>;
};

/**
 * Empty when the family has nothing of the kind.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export function hashedFirstMonth(
  family: Pick<QuoteFamily, "countingFromNextMonth" | "changedClass">
): HashedFirstMonth {
  const byEnrollment = (left: { enrollmentId: string }, right: { enrollmentId: string }) =>
    left.enrollmentId.localeCompare(right.enrollmentId);
  const counting = (family.countingFromNextMonth ?? [])
    .map(({ enrollmentId, startsOn }) => ({ enrollmentId, startsOn }))
    .sort(byEnrollment);
  const changed = (family.changedClass ?? [])
    .flatMap((item) => item.leftClasses.map(({ enrollmentId, leftOn }) => ({ enrollmentId, leftOn })))
    .sort(byEnrollment);
  return {
    ...(counting.length ? { countingFromNextMonth: counting } : {}),
    ...(changed.length ? { changedClass: changed } : {}),
  };
}
