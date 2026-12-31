"use client";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { AT_ONCE } from "@/modules/extra-charges/domain/extra-charge";
import type { SeasonMonthGroup } from "@/modules/season-fees/application/season-fees";

import { ClubIcon } from "../ClubIcon";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";

export type SeasonGroup = Omit<SeasonMonthGroup, "onceOff"> & { look?: LeotardLook; onceOff?: SeasonMonthGroup["onceOff"] };

const FIRST = ["Primer", "Segundo", "Tercer", "Cuarto"] as const;

/** One request: an instalment, or the whole course at once, for some gymnasts of a group. */
export interface SeasonBill {
  groupId: string;
  /** «Base 4, primer plazo». */
  what: string;
  at: number | null;
  athleteIds: string[];
  cents: number;
  dueOn: string;
  currency: string;
}

/** What is sent for the groups she has not left out. Whoever pays at once pays that and no instalment. */
export function billsOf(groups: readonly SeasonGroup[], once: ReadonlySet<string>): SeasonBill[] {
  return groups.flatMap((group): SeasonBill[] => {
    const whole = group.once.filter((id) => once.has(id));
    const bills = group.due.map((due) => ({
      groupId: group.groupId, what: `${group.name}, ${FIRST[due.at!]!.toLowerCase()} plazo`, at: due.at, cents: due.cents, dueOn: due.dueOn, currency: group.currency,
      athleteIds: due.athleteIds.filter((id) => !whole.includes(id)),
    }));
    const first = group.due.find(({ at }) => at === 0);
    const priceOf = (id: string) => group.onceOff?.[id] ?? group.onceCents;
    if (first)
      for (const cents of new Set(whole.map(priceOf)))
        bills.push({ groupId: group.groupId, what: `${group.name}, de una vez`, at: null, cents, dueOn: first.dueOn, currency: group.currency, athleteIds: whole.filter((id) => priceOf(id) === cents) });
    return bills.filter(({ athleteIds }) => athleteIds.length).flatMap((bill) => Array.from({ length: Math.ceil(bill.athleteIds.length / AT_ONCE) }, (_, slice) => ({ ...bill, athleteIds: bill.athleteIds.slice(slice * AT_ONCE, (slice + 1) * AT_ONCE) })));
  });
}

/** The same gymnasts, instalment, price and day are always the same request: repeating it never makes two. */
export function billKey({ groupId, at, athleteIds, cents, dueOn }: SeasonBill): string {
  // Two sums of 32 bits: enough to tell one list of gymnasts from another in the same group and day.
  let [one, other] = [7, 11];
  for (const letter of athleteIds.join()) [one, other] = [(Math.imul(one, 31) + letter.charCodeAt(0)) >>> 0, (Math.imul(other, 131) + letter.charCodeAt(0)) >>> 0];
  return `club-season:${groupId}:${at ?? "once"}:${dueOn}:${cents}:${one.toString(16)}${other.toString(16)}`;
}

export const sendBill = (organizationId: string, locationId: string, period: string, bill: SeasonBill): Promise<unknown> =>
  clubRequest("/api/v1/owner/season-fees", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": billKey(bill) },
    body: JSON.stringify({ organizationId, locationId, groupId: bill.groupId, period, at: bill.at, athleteIds: bill.athleteIds, cents: bill.cents, dueOn: bill.dueOn }),
  });

/** «Primer plazo, 6 × 243 €. De una vez, 1 × 700 €. Hasta el 15 de octubre.» */
function said(bills: readonly SeasonBill[]): string {
  const days = [...new Set(bills.map(({ dueOn }) => dueOn))];
  const until = (day: string) => `hasta el ${longDay(day)}`;
  const parts = bills.map((bill) => `${bill.at === null ? "De una vez" : `${FIRST[bill.at]} plazo`}, ${bill.athleteIds.length} × ${money(bill.cents, bill.currency)}${days.length > 1 ? `, ${until(bill.dueOn)}` : ""}.`);
  return [...parts, ...(days.length === 1 ? [`Hasta el ${longDay(days[0]!)}.`] : [])].join(" ");
}

/** The groups that pay their course in instalments and have one to prepare this month. */
export function SeasonRows({ groups, out, once, locked, onToggle, onOnce }: { groups: readonly SeasonGroup[]; out: ReadonlySet<string>; once: ReadonlySet<string>; locked: boolean; onToggle: (groupId: string) => void; onOnce: (athleteId: string) => void }) {
  if (!groups.length) return null;
  return (
    <section aria-labelledby="season-rows" className="mt-6">
      <h2 id="season-rows" className="text-[24px] font-bold">Pagan el curso a plazos</h2>
      <ul>
        {groups.map((group) => {
          const left = out.has(group.groupId);
          const bills = billsOf([group], once);
          const total = bills.reduce((sum, bill) => sum + bill.cents * bill.athleteIds.length, 0);
          return (
            <li key={group.groupId} className="border-t border-club-line py-1 first:border-0">
              <button type="button" aria-pressed={!left} aria-disabled={locked} onClick={() => (locked ? undefined : onToggle(group.groupId))} className="-mx-3 flex min-h-[72px] w-[calc(100%+24px)] items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-club-fill aria-disabled:hover:bg-transparent">
                <span className="flex w-14 shrink-0">{group.look ? <Leotard look={group.look} empty={left} /> : <ClubIcon name="gimnastas" />}</span>
                <span className="min-w-0 flex-1">
                  <b className={cn("block break-words text-[17px] font-semibold leading-snug", left && "text-club-soft line-through")}>{group.name}</b>
                  <span className="block break-words text-[15px] text-club-soft">
                    {left ? "No se prepara" : said(bills)}
                  </span>
                </span>
                <b className={cn("shrink-0 font-club-display text-[21px] font-bold", left && "text-club-soft line-through")}>{money(total, group.currency)}</b>
              </button>
              {group.once.length && !left && !locked ? (
                <details className="group pb-2 sm:pl-[68px]">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-club-soft hover:text-club-ink [&::-webkit-details-marker]:hidden">
                    ¿Alguna lo paga de una vez? Son {money(group.onceCents, group.currency)}
                    <ClubIcon name="siguiente" className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-wrap gap-2 pb-2">
                    {group.once.map((id) => (
                      <button key={id} type="button" aria-pressed={once.has(id)} onClick={() => onOnce(id)} className="min-h-11 rounded-[14px] bg-club-fill px-4 font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg">
                        {group.names[id]}
                      </button>
                    ))}
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** They owe an instalment, nobody is written down as who pays, and there is nobody to ask for: `asked` are the homes that are asked above. */
export function SeasonHeld({ groups, asked, href }: { groups: readonly SeasonGroup[]; asked: ReadonlySet<string>; href: string }) {
  const held = [...new Set(groups.flatMap((group) => group.held).flatMap(({ name, familyId }) => (familyId && asked.has(familyId) ? [] : [name])))];
  if (!held.length) return null;
  return (
    <p className="mt-6 max-w-[60ch]">
      <b className="font-semibold">Falta decir quién paga.</b> {joinNames(held)} {held.length === 1 ? "tiene" : "tienen"} un plazo del curso y no puede salir todavía.{" "}
      <a href={href} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Ir a Gimnastas</a>
    </p>
  );
}
