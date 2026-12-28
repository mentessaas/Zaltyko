import { daysBetween, mondayOf, plus } from "@/modules/group-season/domain/dates";

import { adviceFor, AREA_OF, AREAS, byWeight, isAdviceId, isIn, type Advice } from "./advice";
import type { ClubFacts } from "./facts";

/** Elvis saw everything at once and said that clubs would be overwhelmed: never more than this in a week, and one at a time. */
export const MOST = 3;

export interface ClubHealth {
  gymnasts: number;
  /** Of the groups that say how many fit. */
  fill: number | null;
  change: number;
  /** In cents, past its day. */
  owed: number;
  months: Array<{ month: string; joined: number; left: number }>;
}
export interface Week {
  /** The best of each area that cannot wait, without what she has already marked. */
  queue: Advice[];
  /** What is there and can wait. */
  others: Advice[];
  health: ClubHealth;
}

export function buildWeek(facts: ClubFacts): Week {
  const all = adviceFor(facts).sort(byWeight(facts.today));
  const monday = mondayOf(facts.today);
  const marked = [...new Set(facts.marks.filter(({ on }) => on >= monday).map(({ advice }) => advice))].filter(isAdviceId);
  // One of each area: what she has done is not followed by another of the same.
  const left = AREAS.filter((area) => !marked.some((id) => AREA_OF[id] === area));
  const best = left.flatMap((area) => all.find((one) => one.area === area) ?? []).sort(byWeight(facts.today));
  const queue = best.filter(({ urgency }) => urgency <= 2).slice(0, Math.max(0, MOST - marked.length));
  return { queue, others: all.filter((one) => !queue.includes(one)), health: healthOf(facts) };
}

function healthOf({ today, groups, gymnasts, debts }: ClubFacts): ClubHealth {
  const sized = groups.filter(({ capacity }) => capacity !== null);
  const places = sized.reduce((sum, { capacity }) => sum + capacity!, 0);
  const lately = (day: string | null) => day !== null && day <= today && daysBetween(day, today) < 30;
  const start = gymnasts.map(({ from }) => from).sort()[0];
  const months: ClubHealth["months"] = [];
  // The month in which the club brought its list is not sixty families that arrived.
  if (start) {
    for (let month = plus(`${start.slice(0, 7)}-28`, 6).slice(0, 7); month <= today.slice(0, 7); month = plus(`${month}-28`, 6).slice(0, 7)) {
      months.push({ month, joined: gymnasts.filter(({ from }) => from.slice(0, 7) === month && from <= today).length, left: gymnasts.filter(({ to }) => to?.slice(0, 7) === month && to <= today).length });
    }
  }
  const brought = start ? plus(start, 14) : today;
  return {
    gymnasts: gymnasts.filter((one) => isIn(one, today)).length,
    fill: places ? Math.round((sized.reduce((sum, { capacity, taken }) => sum + Math.min(capacity!, taken), 0) / places) * 100) : null,
    change: gymnasts.filter(({ from }) => from > brought && lately(from)).length - gymnasts.filter(({ to }) => lately(to)).length,
    owed: debts.reduce((sum, { cents }) => sum + cents, 0),
    months: months.slice(-12),
  };
}
