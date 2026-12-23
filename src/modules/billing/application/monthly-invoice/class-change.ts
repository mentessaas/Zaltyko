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

/** Longest gap between a class left before this month and the next one: classes are weekly, so she missed none. */
const MAX_GAP_DAYS = 7;

/** Reasons to ask the director, besides those of any quoted class. */
type ClassChangeDoubt = "CLASS_CHANGE_OTHER_SITE" | "CLASS_CHANGE_AFTER_PAUSE" | "CLASS_CHANGE_AFTER_GAP";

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
};

/**
 * Classes these athletes attended last month or this one and then left, paused
 * or were moved from, at sites that have not invoiced them this month (each
 * site bills on its own). A place that was only requested or on trial, or a
 * class paused since before, was not attended.
 */
async function readLeftClasses(
  tx: TransactionClient,
  input: Pick<MonthlyInvoiceOptionsInput, "organizationId" | "locationId">,
  bounds: PeriodBounds,
  since: string,
  athleteIds: readonly string[]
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
           ) as "hasFee"
    from zaltyko.enrollments as previous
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
    where previous.organization_id = ${input.organizationId}::uuid
      and previous.athlete_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(athleteIds)}::jsonb))
      and previous.status in ('completed', 'cancelled', 'paused')
      and previous.starts_on <= ${bounds.start}::date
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
    order by previous.id
  `);
  return result.rows as unknown as LeftClassRow[];
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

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
  newRows: readonly QuoteEnrollmentRow[]
): Promise<{ leftClasses: QuoteEnrollmentRow[]; doubts: ReadonlyMap<string, ClassChangeDoubt> }> {
  const leftClasses: QuoteEnrollmentRow[] = [];
  const doubts = new Map<string, ClassChangeDoubt>();
  // Her first new class: the one that says how long she was without any.
  const joined = new Map<string, QuoteEnrollmentRow>();
  for (const row of newRows) {
    const current = joined.get(row.athleteId);
    if (!current || row.startsOn < current.startsOn) joined.set(row.athleteId, row);
  }
  if (joined.size === 0) return { leftClasses, doubts };

  const rows = await readLeftClasses(tx, input, bounds, since, [...joined.keys()]);
  for (const [athleteId, first] of joined) {
    const left = rows.filter((row) => row.athleteId === athleteId);
    if (!left.some((row) => row.hasFee)) continue;
    if (left.some((row) => row.hasFee && !row.here)) {
      doubts.set(athleteId, "CLASS_CHANGE_OTHER_SITE");
      continue;
    }
    // The classes she was in this month or, if none, the last one she left.
    const here = left.filter((row) => row.here);
    const thisMonth = here.filter((row) => row.lastDay > bounds.start);
    const lastDay = here.map((row) => row.lastDay).sort().at(-1)!;
    const usual = thisMonth.length > 0 ? thisMonth : here.filter((row) => row.lastDay === lastDay);
    if (thisMonth.length === 0 && usual.some((row) => row.pausedFirst)) {
      doubts.set(athleteId, "CLASS_CHANGE_AFTER_PAUSE");
    } else if (thisMonth.length === 0 && daysBetween(lastDay, first.startsOn) > MAX_GAP_DAYS) {
      doubts.set(athleteId, "CLASS_CHANGE_AFTER_GAP");
    } else {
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
  }
  return { leftClasses, doubts };
}
