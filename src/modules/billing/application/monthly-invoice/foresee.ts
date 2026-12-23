/**
 * What a change would do to the monthly invoices of some gymnasts: the quote
 * as it is, the change made for real, the quote again, and everything undone.
 * A preview made of this cannot say something different from what happens.
 *
 * The change takes the academy's lock, which stops everybody else's writes. So
 * the first quote is read before it, and both only of these gymnasts' families.
 */
import { sql } from "drizzle-orm";

import type { TransactionClient } from "@/lib/db-transactions";
import type { InvoiceMonth, InvoiceOutlook } from "@/modules/billing/domain/invoice-outlook";

import type { MonthlyInvoiceOptionsInput } from "./inputs";
import { buildMonthlyInvoiceOptions } from "./quote";

type Quote = Awaited<ReturnType<typeof buildMonthlyInvoiceOptions>>;
type Scope = Omit<MonthlyInvoiceOptionsInput, "servicePeriod" | "onlyAthleteIds">;

const NOT_ON_IT: InvoiceOutlook = { state: "not_on_it", amountCents: null };
const asIds = (values: readonly string[]) => sql`(select value::uuid from jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;

/** These gymnasts and whoever has been in a family with one of them. */
async function withTheirSisters(tx: TransactionClient, input: Scope, athleteIds: readonly string[]): Promise<string[]> {
  const { rows } = await tx.execute(sql`
    select distinct sister.athlete_id::text as id
    from zaltyko.family_members as hers
    join zaltyko.family_members as sister
      on sister.organization_id = hers.organization_id and sister.family_id = hers.family_id
    where hers.organization_id = ${input.organizationId}::uuid and hers.athlete_id in ${asIds(athleteIds)}
  `);
  return [...new Set([...athleteIds, ...rows.map((row) => String(row.id))])];
}

/** What the invoices already out charge each of them, by `month:athlete`. */
async function readIssued(
  tx: TransactionClient,
  input: Scope,
  months: readonly string[],
  athleteIds: readonly string[]
): Promise<Map<string, number>> {
  const { rows } = await tx.execute(sql`
    select to_char(line.service_period_start, 'YYYY-MM') as month,
           coalesce(line.athlete_id, enrollment.athlete_id)::text as id,
           sum(line.amount_cents)::float8 as "amountCents"
    from zaltyko.invoice_lines as line
    join zaltyko.invoices as invoice
      on invoice.organization_id = line.organization_id and invoice.id = line.invoice_id
     and invoice.voided_at is null and invoice.status <> 'void'
     and (invoice.location_id = ${input.locationId}::uuid or invoice.location_id is null)
    left join zaltyko.enrollments as enrollment
      on enrollment.organization_id = line.organization_id and enrollment.id = line.enrollment_id
    where line.organization_id = ${input.organizationId}::uuid
      and line.line_type = 'monthly_fee'
      and to_char(line.service_period_start, 'YYYY-MM') in (select jsonb_array_elements_text(${JSON.stringify(months)}::jsonb))
      and coalesce(line.athlete_id, enrollment.athlete_id) in ${asIds(athleteIds)}
    group by 1, 2
  `);
  return new Map(rows.map((row) => [`${String(row.month)}:${String(row.id)}`, Number(row.amountCents)]));
}

function outlookOf(quote: Quote, athleteId: string): InvoiceOutlook {
  if (quote.unassignedEnrollments.some((item) => item.athleteId === athleteId && item.status === "active")) {
    return { state: "waits", amountCents: null };
  }
  const families = quote.families.filter((family) => family.enrollments.some((item) => item.athleteId === athleteId));
  // Hers would be in `issued`: it went out without her.
  if (families.some((family) => family.existingInvoiceId !== null && !family.existingInvoiceVoided)) return NOT_ON_IT;
  for (const family of families) {
    const line = family.lines.find((item) => item.athleteId === athleteId);
    if (line && family.canIssue) return { state: "goes_out", amountCents: line.amountCents };
    const counts = family.enrollments.some(
      (item) =>
        item.athleteId === athleteId &&
        (item.status === "active" || item.leftOn !== undefined) &&
        !family.countingFromNextMonth?.some((next) => next.enrollmentId === item.enrollmentId)
    );
    // Without her on it, a family that waits for a sister is not hers to tell.
    if (line || counts) return { state: "waits", amountCents: line?.amountCents ?? null };
  }
  return NOT_ON_IT;
}

class Undo extends Error {}

/** `change` runs in a savepoint that is always rolled back. The actor must be able to read invoices. */
export async function foreseeInvoices(
  tx: TransactionClient,
  input: Scope & { months: readonly string[]; athleteIds: readonly string[] },
  change: (tx: TransactionClient) => Promise<unknown>
): Promise<Map<string, InvoiceMonth[]>> {
  const { months, athleteIds, ...scope } = input;
  if (athleteIds.length === 0) return new Map();
  const onlyAthleteIds = await withTheirSisters(tx, scope, athleteIds);
  const issued = await readIssued(tx, scope, months, athleteIds);
  const outlook = async (client: TransactionClient) => {
    const byMonth = new Map<string, Map<string, InvoiceOutlook>>();
    for (const month of months) {
      const quote = await buildMonthlyInvoiceOptions(client, { ...scope, servicePeriod: month, onlyAthleteIds });
      byMonth.set(month, new Map(athleteIds.map((id) => [id, outlookOf(quote, id)])));
    }
    return byMonth;
  };

  const before = await outlook(tx);
  let after = before;
  await tx
    .transaction(async (savepoint) => {
      await change(savepoint);
      after = await outlook(savepoint);
      throw new Undo();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Undo)) throw error;
    });

  return new Map(
    athleteIds.map((id) => [
      id,
      months.map((month) => {
        const charged = issued.get(`${month}:${id}`);
        if (charged !== undefined) {
          // It stays out, whatever class she is in now.
          const out: InvoiceOutlook = { state: "issued", amountCents: charged };
          return { month, before: out, after: out };
        }
        return { month, before: before.get(month)!.get(id)!, after: after.get(month)!.get(id)! };
      }),
    ])
  );
}

/** Every month from the one of `from` to the one of `to`, and always this one and the next. At most the last twelve. */
export function monthsAround(today: string, { from = today, to = today }: { from?: string; to?: string } = {}): string[] {
  const index = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
  const last = Math.max(index(today) + 1, index(to));
  const first = Math.max(Math.min(index(today), index(from)), last - 11);
  return Array.from({ length: last - first + 1 }, (_, offset) => {
    const month = first + offset;
    return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
  });
}
