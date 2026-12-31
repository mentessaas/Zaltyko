import type { Leotard } from "@/lib/club-ui/design";
import { monthOfCourse, monthsLeft, monthWord } from "@/modules/club-rules/domain/course";
import { mondayOf, plus } from "@/modules/group-season/domain/dates";
import { fullDay } from "@/modules/group-season/domain/words-of-days";

import type { Advice, Place, Source } from "./advice";
import type { ClubFacts } from "./facts";
import { buildWeek } from "./week";
import { money } from "./words";

/** One thing to do, as the screen gets it: written out, and with nothing of the club that is not in it. */
export interface WeekTask {
  id: string;
  title: string;
  why: string;
  minutes: number;
  look: Leotard | null;
  steps: string[];
  people: Array<{ id: string; name: string; line: string; look: Leotard | null; text?: string; phone?: string; email?: string }>;
  message?: { to: string; text: string };
  mind?: string;
  /** What is at stake, in one sentence. */
  stake?: string;
  open?: { href: string; label: string; main: boolean };
  sources: Source[];
  about: string[];
}
export interface BusinessWeekView {
  organizationId: string;
  club: string;
  /** «lunes 11 de enero». */
  day: string;
  nextMonday: string;
  /** Without gymnasts there is nothing to advise about yet. */
  started: boolean;
  tasks: WeekTask[];
  others: WeekTask[];
  health: { gymnasts: number; fill: number | null; change: number; owed: string; months: Array<{ month: string; joined: number; left: number }> };
}

/** `noticesPath` is where a notice is written to the families: it depends on what the club has on. */
export function weekView(facts: ClubFacts, organizationId: string, noticesPath: string): BusinessWeekView {
  const { queue, others, health } = buildWeek(facts);
  const { today, currency, course } = facts;
  const looks = new Map(facts.groups.map(({ id, look }) => [id, look]));
  const lookOf = (group: string | null) => (group && looks.get(group)) || null;
  const to = (path: string, more: Record<string, string> = {}) => `${path}?${new URLSearchParams({ organizationId, ...more })}`;
  const places: Record<Place, string> = {
    requests: to("/owner/requests"), fees: to("/owner/payments"), notices: to(noticesPath), schedule: to("/owner/calendar"),
    list: to("/owner", facts.lists.id ? { sessionId: facts.lists.id } : {}),
  };
  const stake = ({ money: at }: Advice) => {
    if (!at) return undefined;
    const month = money(at.cents, currency);
    if (at.once) return `${month}: ${at.how}.`;
    // Where nobody has said when the course ends, the month says enough.
    const whole = course ? ` ${monthOfCourse(today, course) ? `Hasta ${monthWord(course.end)}` : "En todo el curso"}, ${money(at.cents * monthsLeft(today, course), currency)}.` : "";
    return `${month} al mes: ${at.how}.${whole} No es una promesa: es lo que hay en juego.`;
  };
  const task = (one: Advice): WeekTask => ({
    id: one.id, title: one.title, why: one.why, minutes: one.minutes, look: lookOf(one.group), steps: one.steps, sources: one.sources, about: one.about,
    people: one.people.map(({ group, phone, email, ...person }) => ({ ...person, look: lookOf(group), ...(phone ? { phone } : email ? { email } : {}) })),
    ...(one.message ? { message: one.message } : {}), ...(one.mind ? { mind: one.mind } : {}), ...(one.money ? { stake: stake(one) } : {}),
    ...(one.open ? { open: { href: places[one.open.place], label: one.open.label, main: Boolean(one.open.main) } } : {}),
  });
  return {
    organizationId, club: facts.club, day: fullDay(today), nextMonday: fullDay(plus(mondayOf(today), 7)), started: facts.gymnasts.length > 0,
    tasks: queue.map(task), others: others.map(task), health: { ...health, owed: money(health.owed, currency) },
  };
}
