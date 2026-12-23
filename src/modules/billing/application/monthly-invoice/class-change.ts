/**
 * A gymnast who was already paying and changed class (ADR-0034): the month
 * goes out with her usual fee, the one of last month's invoice or, if it went
 * up on day 1 and she was still in the class, the new one. The class she
 * left is quoted as if she had stayed, so it meets every check of any other
 * class and its enrollment and price assignment back the line. In doubt there
 * is no line and the family waits, with a reason.
 */
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";

import type { MonthlyInvoiceOptionsInput, PeriodBounds } from "./inputs";
import type { QuoteEnrollmentRow } from "./quote-reads";

/** Longest time without a class for it to be the same change: classes are weekly, so she missed none. */
const MAX_GAP_DAYS = 7;

/** Reasons to ask the director, besides those of any quoted class. */
type ClassChangeDoubt =
  /**
   * The class she left does not have the fee of last month's invoice here,
   * there was no such invoice, or she paid at another site. One reason for
   * all, so who manages one site is not told about another.
   */
  | "CLASS_CHANGE_FEE_UNCLEAR"
  | "CLASS_CHANGE_AFTER_PAUSE"
  | "CLASS_CHANGE_AFTER_GAP"
  /** The invoice went out between leaving and joining, without her. */
  | "CLASS_CHANGE_NOT_INVOICED";

type Scope = Pick<MonthlyInvoiceOptionsInput, "organizationId" | "locationId">;
type Joining = { athleteId: string; familyId: string };

type LeftClassRow = {
  athleteId: string;
  enrollmentId: string;
  locationId: string;
  classTemplateId: string;
  className: string;
  classEffectiveFrom: string;
  status: string;
  startsOn: string;
  /** Last day she attended: when she left it or paused it. */
  lastDay: string;
  pausedFirst: boolean;
  hasFee: boolean;
  /** Plan, amount and currency, when they are the same all the invoiced month. */
  fee: string | null;
  /**
   * The fee that ended the day before the invoiced month, when last month's
   * invoice was for this same class: `fee` is then its new price. In another
   * class it could be a dearer class and not a rise.
   */
  feeBefore: string | null;
};

/**
 * Classes these athletes attended since `since` and then left, paused or were
 * moved from, at any site. A place that was only requested or on trial, or a
 * class paused since before, was not attended.
 */
async function readLeftClasses(
  tx: TransactionClient,
  input: Scope,
  bounds: PeriodBounds,
  since: string,
  athleteIds: readonly string[]
): Promise<LeftClassRow[]> {
  const result = await tx.execute(sql`
    select previous.athlete_id::text as "athleteId",
           previous.id::text as "enrollmentId",
           previous.location_id::text as "locationId",
           class.id::text as "classTemplateId",
           class.name as "className",
           class.effective_from::text as "classEffectiveFrom",
           previous.status::text as status,
           previous.starts_on::text as "startsOn",
           attended.last_day::text as "lastDay",
           pause.starts_on is not null as "pausedFirst",
           (
             previous.price_plan_id is not null
             or exists (
               select 1 from zaltyko.enrollment_price_assignments as fee
               where fee.organization_id = previous.organization_id and fee.enrollment_id = previous.id
             )
           ) as "hasFee",
           (
             select concat_ws(':', fee.price_plan_id, fee.unit_amount_cents, fee.currency)
             from zaltyko.enrollment_price_assignments as fee
             where fee.organization_id = previous.organization_id
               and fee.enrollment_id = previous.id
               and fee.starts_on <= ${bounds.start}::date
               and (fee.ends_on is null or fee.ends_on >= ${bounds.end}::date)
             limit 1
           ) as fee,
           (
             select concat_ws(':', before.price_plan_id, before.unit_amount_cents, before.currency)
             from zaltyko.enrollment_price_assignments as before
             where before.organization_id = previous.organization_id
               and before.enrollment_id = previous.id
               and before.ends_on = ${bounds.start}::date - 1
               and exists (
                 select 1 from zaltyko.invoice_line_enrollments as covered
                 join zaltyko.invoice_lines as line
                   on line.organization_id = covered.organization_id and line.id = covered.invoice_line_id
                 join zaltyko.invoices as invoice
                   on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
                 where covered.organization_id = previous.organization_id
                   and covered.enrollment_id = previous.id
                   and line.line_type = 'monthly_fee'
                   and line.service_period_start = ${since}::date
                   and line.service_period_end = ${bounds.start}::date - 1
                   and invoice.voided_at is null
                   and invoice.status <> 'void'
               )
             limit 1
           ) as "feeBefore"
    from zaltyko.enrollments as previous
    join zaltyko.class_templates as class
      on class.organization_id = previous.organization_id and class.id = previous.class_template_id
    left join lateral (
      select max(candidate.starts_on) as starts_on from zaltyko.enrollment_pauses as candidate
      where candidate.organization_id = previous.organization_id
        and candidate.enrollment_id = previous.id
        and (candidate.ends_on is null or candidate.ends_on >= previous.ends_on)
        -- Not one that began after she had left.
        and (previous.ends_on is null or candidate.starts_on <= previous.ends_on)
    ) as pause on true
    cross join lateral (
      select coalesce(pause.starts_on, previous.ends_on, ${bounds.start}::date) as last_day
    ) as attended
    where previous.organization_id = ${input.organizationId}::uuid
      and previous.athlete_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(athleteIds)}::jsonb))
      and previous.status in ('completed', 'cancelled', 'paused')
      and previous.starts_on <= ${bounds.end}::date
      and attended.last_day >= ${since}::date
      -- Transferred while paused: the new enrollment is paused from its first day.
      and attended.last_day > previous.starts_on
      and not exists (
        select 1 from zaltyko.enrollment_status_history as closing
        where closing.organization_id = previous.organization_id
          and closing.enrollment_id = previous.id
          and closing.to_status in ('completed', 'cancelled')
          and closing.from_status in ('pending', 'trial')
      )
    order by previous.starts_on, previous.id
  `);
  return result.rows as unknown as LeftClassRow[];
}

type InvoicedLine = { athleteId: string; familyId: string; locationId: string | null; month: string; fee: string };

/** Lines of the whole of last month and of this one, not voided, of these athletes and of their families. */
async function readInvoicedLines(
  tx: TransactionClient,
  input: Scope,
  months: readonly string[],
  joining: readonly Joining[]
): Promise<InvoicedLine[]> {
  const ids = (values: string[]) => sql`(select value::uuid from jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
  const result = await tx.execute(sql`
    select coalesce(line.athlete_id, enrollment.athlete_id)::text as "athleteId",
           invoice.family_id::text as "familyId",
           invoice.location_id::text as "locationId",
           line.service_period_start::text as month,
           concat_ws(':', line.price_plan_id, line.unit_amount_cents, line.currency) as fee
    from zaltyko.invoice_lines as line
    join zaltyko.invoices as invoice
      on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
    left join zaltyko.enrollments as enrollment
      on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
    where line.organization_id = ${input.organizationId}::uuid
      and line.line_type = 'monthly_fee'
      and line.service_period_start in (select value::date from jsonb_array_elements_text(${JSON.stringify(months)}::jsonb))
      -- Part of a month says nothing about her monthly fee.
      and line.service_period_end = (line.service_period_start + interval '1 month - 1 day')::date
      and invoice.voided_at is null
      and invoice.status <> 'void'
      and (
        coalesce(line.athlete_id, enrollment.athlete_id) in ${ids(joining.map((item) => item.athleteId))}
        or invoice.family_id in ${ids(joining.map((item) => item.familyId))}
      )
  `);
  return result.rows as unknown as InvoicedLine[];
}

/** Whether she was ever longer than MAX_GAP_DAYS without a class between `from` and `to`. */
function hasLongGap(from: string, to: string, between: readonly LeftClassRow[]): boolean {
  let day = from;
  for (const next of [...between.filter((row) => row.startsOn < to), { startsOn: to, lastDay: to }]) {
    if ((Date.parse(next.startsOn) - Date.parse(day)) / 86_400_000 > MAX_GAP_DAYS) return true;
    if (next.lastDay > day) day = next.lastDay;
  }
  return false;
}

/**
 * The classes she left whose fee is her usual one, the doubt, or nothing when
 * she was not paying or another invoice already has her.
 */
function usualClasses(args: {
  locationId: string;
  familyId: string;
  bounds: PeriodBounds;
  since: string;
  joinedOn: string;
  left: readonly LeftClassRow[];
  /** Hers and her family's. */
  lines: readonly InvoicedLine[];
  athleteId: string;
}): LeftClassRow[] | ClassChangeDoubt {
  const { locationId, bounds } = args;
  const hers = args.lines.filter((line) => line.athleteId === args.athleteId);
  const thisMonthHere = (line: InvoicedLine) => line.month === bounds.start && line.locationId === locationId;
  if (hers.some((line) => thisMonthHere(line) && line.familyId !== args.familyId)) return [];
  // Her family's invoice already has her: that settles what she pays this
  // month, and a retry has to find the same lines again.
  const settled = hers.some(thisMonthHere);
  const usualFees = new Set(
    hers.filter((line) => line.month === args.since && line.locationId === locationId).map((line) => line.fee)
  );

  const before = args.left.filter((row) => row.startsOn <= bounds.start && row.hasFee);
  if (!before.some((row) => row.locationId === locationId)) {
    const unpaidElsewhere = before.some(
      (row) => !hers.some((line) => line.month === bounds.start && line.locationId === row.locationId)
    );
    return unpaidElsewhere || usualFees.size > 0 ? "CLASS_CHANGE_FEE_UNCLEAR" : [];
  }
  if (!settled && args.lines.some((line) => thisMonthHere(line) && line.familyId === args.familyId)) {
    return "CLASS_CHANGE_NOT_INVOICED";
  }

  // The classes here she was in this month or, if none, the last one she left.
  const here = args.left.filter((row) => row.locationId === locationId);
  const earlier = here.filter((row) => row.startsOn <= bounds.start);
  const thisMonth = earlier.filter((row) => row.lastDay > bounds.start);
  const lastDay = earlier.map((row) => row.lastDay).sort().at(-1)!;
  const last = thisMonth.length > 0 ? thisMonth : earlier.filter((row) => row.lastDay === lastDay);
  if (!settled) {
    if (last.some((row) => row.pausedFirst && row.lastDay < bounds.start)) return "CLASS_CHANGE_AFTER_PAUSE";
    const between = here.filter((row) => row.startsOn > bounds.start);
    if (hasLongGap(lastDay, args.joinedOn, between)) return "CLASS_CHANGE_AFTER_GAP";
    // Her usual fee is the one of last month's invoice, or the new price of that
    // same class if it changed on day 1 and she was in it with that price. A
    // class with no fee for the whole month goes on: the quote stops it with its
    // own reason.
    const isUsual = (row: LeftClassRow) =>
      row.fee === null ||
      usualFees.has(row.fee) ||
      (row.feeBefore !== null && usualFees.has(row.feeBefore) && row.lastDay > bounds.start);
    if (!last.every(isUsual)) return "CLASS_CHANGE_FEE_UNCLEAR";
  }
  // Closed and enrolled again in the same class: one class.
  return last.filter(
    (row, index) => !last.slice(index + 1).some((other) => other.classTemplateId === row.classTemplateId)
  );
}

/**
 * For athletes whose only classes this month are new: the classes whose fee
 * they pay this month, or the doubt. Who was not paying appears in neither.
 *
 * @internal Uso exclusivo de monthly-invoice/*; la API pública está en
 * monthly-invoice-service.ts.
 */
export async function readClassChanges(
  tx: TransactionClient,
  input: Scope,
  bounds: PeriodBounds,
  since: string,
  newRows: ReadonlyArray<{ row: QuoteEnrollmentRow; familyId: string }>
): Promise<{ leftClasses: QuoteEnrollmentRow[]; doubts: ReadonlyMap<string, ClassChangeDoubt> }> {
  const leftClasses: QuoteEnrollmentRow[] = [];
  const doubts = new Map<string, ClassChangeDoubt>();
  // Her first new class: the one that says how long she was without any.
  const joined = new Map<string, { row: QuoteEnrollmentRow; familyId: string }>();
  for (const item of newRows) {
    const current = joined.get(item.row.athleteId);
    if (!current || item.row.startsOn < current.row.startsOn) joined.set(item.row.athleteId, item);
  }
  if (joined.size === 0) return { leftClasses, doubts };

  const joining = [...joined].map(([athleteId, { familyId }]) => ({ athleteId, familyId }));
  const left = await readLeftClasses(tx, input, bounds, since, [...joined.keys()]);
  const lines = await readInvoicedLines(tx, input, [since, bounds.start], joining);
  for (const [athleteId, { row: first, familyId }] of joined) {
    const usual = usualClasses({
      locationId: input.locationId.toLowerCase(),
      familyId,
      bounds,
      since,
      joinedOn: first.startsOn,
      left: left.filter((row) => row.athleteId === athleteId),
      lines,
      athleteId,
    });
    if (typeof usual === "string") {
      doubts.set(athleteId, usual);
      continue;
    }
    for (const row of usual) {
      leftClasses.push({
        enrollmentId: row.enrollmentId,
        athleteId,
        classTemplateId: row.classTemplateId,
        className: row.className,
        classEffectiveFrom: row.classEffectiveFrom,
        // It went on or the club closed it: she changed class all the same.
        classEffectiveTo: null,
        athleteName: first.athleteName,
        familySortName: first.familySortName,
        givenSortName: first.givenSortName,
        // Quoted as if she had stayed; `left` keeps what really happened.
        status: "active",
        startsOn: row.startsOn,
        endsOn: null,
        left: { on: row.lastDay, status: row.status },
      });
    }
  }
  return { leftClasses, doubts };
}
