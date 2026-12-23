/**
 * A gymnast who was already paying and changed class (ADR-0034): the month
 * goes out with her usual fee. The class she left is quoted as if she had
 * stayed, so it meets every check of any other class and its enrollment and
 * price assignment back the line. In doubt there is no line and the family
 * waits, with a reason.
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
   * What she left does not show a usual fee here: she was hardly in it, or
   * she paid at another site. One reason for both, so who manages one site is
   * not told about another.
   */
  | "CLASS_CHANGE_FEE_UNCLEAR"
  | "CLASS_CHANGE_AFTER_PAUSE"
  | "CLASS_CHANGE_AFTER_GAP";

type LeftClassRow = {
  athleteId: string;
  enrollmentId: string;
  classTemplateId: string;
  className: string;
  classEffectiveFrom: string;
  classEffectiveTo: string | null;
  status: string;
  startsOn: string;
  here: boolean;
  /** Last day she attended: when she left it or paused it. */
  lastDay: string;
  pausedFirst: boolean;
  hasFee: boolean;
  /** Plan, amount and currency on her last day. */
  fee: string | null;
  /** That site already has her in an invoice of the month. */
  invoiced: boolean;
};

/**
 * Classes these athletes attended since `since` and then left, paused or were
 * moved from. A place that was only requested or on trial, or a class paused
 * since before, was not attended. The invoice of her own family at this site
 * does not count as `invoiced`: the quote already reports it, and a retry has
 * to find the same lines again.
 */
async function readLeftClasses(
  tx: TransactionClient,
  input: Pick<MonthlyInvoiceOptionsInput, "organizationId" | "locationId">,
  bounds: PeriodBounds,
  since: string,
  athletes: ReadonlyArray<{ id: string; familyId: string }>
): Promise<LeftClassRow[]> {
  const result = await tx.execute(sql`
    select previous.athlete_id::text as "athleteId",
           previous.id::text as "enrollmentId",
           class.id::text as "classTemplateId",
           class.name as "className",
           class.effective_from::text as "classEffectiveFrom",
           class.effective_to::text as "classEffectiveTo",
           previous.status::text as status,
           previous.starts_on::text as "startsOn",
           previous.location_id = ${input.locationId}::uuid as here,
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
               and fee.starts_on <= attended.last_day
               and (fee.ends_on is null or fee.ends_on >= attended.last_day)
             order by fee.starts_on desc
             limit 1
           ) as fee,
           exists (
             select 1 from zaltyko.invoice_lines as line
             join zaltyko.invoices as invoice
               on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
             where line.organization_id = previous.organization_id
               and invoice.location_id = previous.location_id
               and not (invoice.location_id = ${input.locationId}::uuid and invoice.family_id = athlete.family_id)
               and line.line_type = 'monthly_fee'
               and line.service_period_start = ${bounds.start}::date
               and line.service_period_end = ${bounds.end}::date
               and (line.athlete_id = previous.athlete_id or line.enrollment_id = previous.id)
               and invoice.voided_at is null
               and invoice.status <> 'void'
           ) as invoiced
    from jsonb_to_recordset(
      ${JSON.stringify(athletes.map(({ id, familyId }) => ({ id, family_id: familyId })))}::jsonb
    ) as athlete(id uuid, family_id uuid)
    join zaltyko.enrollments as previous
      on previous.organization_id = ${input.organizationId}::uuid and previous.athlete_id = athlete.id
    join zaltyko.class_templates as class
      on class.organization_id = previous.organization_id and class.id = previous.class_template_id
    left join lateral (
      select max(candidate.starts_on) as starts_on from zaltyko.enrollment_pauses as candidate
      where candidate.organization_id = previous.organization_id
        and candidate.enrollment_id = previous.id
        and (candidate.ends_on is null or candidate.ends_on >= previous.ends_on)
    ) as pause on true
    cross join lateral (
      select coalesce(pause.starts_on, previous.ends_on, ${bounds.start}::date) as last_day
    ) as attended
    where previous.status in ('completed', 'cancelled', 'paused')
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
 * The classes whose fee is her usual one, the doubt, or nothing when she was
 * not paying or another invoice already has her.
 */
function usualClasses(
  left: readonly LeftClassRow[],
  bounds: PeriodBounds,
  since: string,
  joinedOn: string
): LeftClassRow[] | ClassChangeDoubt {
  const before = left.filter((row) => row.startsOn <= bounds.start);
  if (!before.some((row) => row.hasFee)) return [];
  // The ones she was in this month or, if none, the last one she left.
  const thisMonth = before.filter((row) => row.lastDay > bounds.start);
  const lastDay = before.map((row) => row.lastDay).sort().at(-1)!;
  const last = thisMonth.length > 0 ? thisMonth : before.filter((row) => row.lastDay === lastDay);

  const here = last.filter((row) => row.here);
  if (here.some((row) => row.invoiced)) return [];
  if (!here.some((row) => row.hasFee)) {
    return last.every((row) => row.invoiced) ? [] : "CLASS_CHANGE_FEE_UNCLEAR";
  }
  if (here.some((row) => row.pausedFirst && row.lastDay < bounds.start)) return "CLASS_CHANGE_AFTER_PAUSE";
  const until = here.map((row) => row.lastDay).sort().at(-1)!;
  if (hasLongGap(until, joinedOn, left.filter((row) => row.startsOn > bounds.start || row.lastDay > until))) {
    return "CLASS_CHANGE_AFTER_GAP";
  }
  // A fee is usual when she had it all last month, there or in the class
  // before: a day in the wrong class says nothing about what she pays.
  const established = (row: LeftClassRow) =>
    row.startsOn <= since ||
    (row.fee !== null && before.some((other) => other.here && other.startsOn <= since && other.fee === row.fee));
  if (!here.every(established)) return "CLASS_CHANGE_FEE_UNCLEAR";

  // Closed and enrolled again in the same class with the same fee: one class.
  return here.filter(
    (row, index) =>
      !here.slice(index + 1).some((other) => other.classTemplateId === row.classTemplateId && other.fee === row.fee)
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
  input: Pick<MonthlyInvoiceOptionsInput, "organizationId" | "locationId">,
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

  const rows = await readLeftClasses(
    tx,
    input,
    bounds,
    since,
    [...joined].map(([id, { familyId }]) => ({ id, familyId }))
  );
  for (const [athleteId, { row: first }] of joined) {
    const usual = usualClasses(
      rows.filter((row) => row.athleteId === athleteId),
      bounds,
      since,
      first.startsOn
    );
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
        classEffectiveTo: row.classEffectiveTo,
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
