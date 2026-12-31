/**
 * What the demo shows besides the afternoon: «Tu semana», the season of a group, the plan of a class and a diploma. The screens are the real ones and so are the rules that write them: here there is only the invented club.
 */
import { SPANISH_COURSE } from "@/modules/club-rules/domain/course";
import type { ClubFacts } from "@/modules/business-week/domain/facts";
import { weekView, type BusinessWeekView } from "@/modules/business-week/domain/view";
import { answersOf, competes, draftOf, firstAnswers, seasonAnswersSchema, type SeasonAnswers, type SeasonDraft } from "@/modules/group-season/domain/answers";
import { classDay, type ClassDay } from "@/modules/group-season/domain/class-day";
import { buildMacroSeason } from "@/modules/group-season/domain/macro/answers";
import type { Sport } from "@/modules/group-season/domain/macro/programme";
import type { SessionPlanPageView } from "@/modules/session-plans/domain/session-plan";
import type { DiplomaView } from "@/modules/skill-levels/domain/skill-levels";

import {
  COACH, demoClock, demoDay, GROUPS, groupId, GYMNASTS, id, inGroup, lastLessons, lessonsOf, LEVELS, lookOf, markOf, OWES, TEMPLATE, toClass, weekdayOf,
  type Group, type Gymnast, type Lesson,
} from "./demo-club";
import { addDays, DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME, localToIso } from "./demo-fixtures";

/* «Tu semana». */

/** In September of the course that is going. */
const courseStart = (day: string) => `${Number(day.slice(0, 4)) - (day.slice(5) < "08-01" ? 1 : 0)}-09-07`;
/** Two of them have stopped coming, and one has just arrived. */
const AWAY = new Set([26, 47]);
const NEW = 13;

export function demoBusinessWeek(now = new Date()): BusinessWeekView {
  const day = demoDay(now);
  const lists = lessonsOf(addDays(day, weekdayOf(day) === 1 ? -3 : -1)).at(-1)!;
  const facts: ClubFacts = {
    today: day, club: DEMO_ORGANIZATION_NAME, director: "Ana", country: "ES", course: SPANISH_COURSE, off: [], currency: "EUR", open: true,
    groups: GROUPS.map((group) => ({
      id: groupId(group.n), name: group.name, look: lookOf(group.n), capacity: group.size + 3, taken: group.size, fee: group.fee,
      slots: group.slots.map(([weekday, time]) => ({ day: weekday, time })), next: nextOf(group, day), coaches: [COACH[group.coach].name], competes: group.n > 2, sport: SEASON[group.n]!.sport,
    })),
    gymnasts: GYMNASTS.map((one) => ({
      id: one.athleteId, name: one.givenName, born: one.born, family: one.familyId, guardian: one.adult.split(" ")[0]!, phone: null, paused: false,
      group: groupId(one.group.n), from: one.i === NEW ? addDays(day, -30) : courseStart(day), to: null, seen: seen(one, now),
    })),
    requests: [{ id: id(9100), asks: "Teresa", phone: null, email: null, gymnast: "Vega", year: Number(day.slice(0, 4)) - 7, on: addDays(day, -2), answered: null }],
    link: null,
    debts: GYMNASTS.filter(({ i }) => OWES.get(i)).map((one) => ({
      family: one.familyId, payer: one.adult.split(" ")[0]!, phone: null, gymnasts: [one.givenName], cents: one.group.fee, since: addDays(day, -12), months: [day.slice(0, 7)],
      group: groupId(one.group.n),
    })),
    lists: { count: 1, id: lists.id, name: lists.group.name },
    marks: [],
  };
  return weekView(facts, DEMO_ORGANIZATION_ID, "/owner/avisos");
}
const seen = (one: Gymnast, now: Date) =>
  lastLessons(one, now).map((lesson, back) => {
    const mark = AWAY.has(one.i) && back < 4 ? "absent" : markOf(one, lesson);
    return { day: lesson.date, here: mark === "present" || mark === "late", excused: mark === "excused" };
  }).reverse();

function nextOf(group: Group, day: string) {
  const next = Array.from({ length: 7 }, (_, ahead) => addDays(day, ahead + 1)).flatMap(lessonsOf).find(({ group: other }) => other.n === group.n);
  return next ? { day: next.date, time: group.slots.find(([weekday]) => weekday === weekdayOf(next.date))![1] } : null;
}

/* The season of each group. */

const SEASON: Record<number, { who: SeasonAnswers["who"]; sport: Sport }> = {
  1: { who: "peques", sport: "gaf" }, 2: { who: "iniciacion", sport: "gaf" }, 3: { who: "base3", sport: "gaf" }, 4: { who: "base5", sport: "gaf" },
  5: { who: "gri3", sport: "gr" }, 6: { who: "grc4", sport: "gr" }, 7: { who: "base7", sport: "gaf" },
};
const minutesOf = ([, from, to]: Group["slots"][number]) => {
  const at = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  return at(to) - at(from);
};

/** What each group answered in September. The demo has classes also in the holidays, so the ones of now are left out. */
function draftOfGroup(group: Group, day: string): SeasonDraft {
  const { who, sport } = SEASON[group.n]!;
  const from = courseStart(day);
  const first = firstAnswers({
    today: from, country: "ES", days: group.slots.map(([weekday]) => weekday), minutes: minutesOf(group.slots[0]!), girls: group.size, youngest: group.age, sports: [sport],
  });
  const year = Number(from.slice(0, 4)) + 1;
  const main = who === "peques" ? null : `${year}-06-12`;
  return {
    ...first, who, main, name: who === "iniciacion" ? first.name : "Campeonato de fin de curso",
    minutes: who === "peques" || who === "iniciacion" ? first.minutes : Math.max(60, first.minutes),
    off: first.off.filter((one) => one.to < addDays(day, -7) || one.from > addDays(day, 7)), own: null, asks: [],
    meets: who === "peques" || who === "iniciacion" ? [] : [{ date: `${year}-03-06`, name: "Control del club" }],
  };
}
export function demoAnswers(group: Group, day: string): SeasonAnswers {
  const answers = seasonAnswersSchema.parse(answersOf(draftOfGroup(group, day)));
  if (!competes(answers)) return answers;
  // They had already begun with most of what the level asks for: a sample group arrives with nearly everything, not with nothing.
  const late = buildMacroSeason(answers).plan.tracks.filter((one) => one.late).map(({ id: one }) => one);
  return { ...answers, controls: [{ on: answers.from, marks: Object.fromEntries(late.slice(0, -1).map((one) => [one, 2])) }] };
}

/** The one of the address, or the one that is on the floor. */
export const demoGroup = (asked: string | undefined) => GROUPS.find(({ n }) => groupId(n) === asked) ?? GROUPS[3]!;

export function demoSeason(asked: string | undefined, now = new Date()) {
  const group = demoGroup(asked);
  const today = demoDay(now);
  const answers = demoAnswers(group, today);
  return {
    group: { id: groupId(group.n), name: group.name }, look: lookOf(group.n), today, saved: { answers, revision: 1 }, start: draftOf(answers), country: "ES",
    sports: [SEASON[group.n]!.sport],
    sessions: Array.from({ length: 28 }, (_, ahead) => addDays(today, ahead)).flatMap((date) => lessonsOf(date).filter((one) => one.group.n === group.n).map((one) => ({ id: one.id, date }))),
  };
}

/* The plan of a class. */

export const DEMO_SEASON_GROUPS = GROUPS.map(({ n, name }) => ({ id: groupId(n), name, look: lookOf(n) }));

/** The class of the address; else the next one of the group asked for, today or after. */
function lessonFor({ sessionId, group: asked }: { sessionId?: string; group?: string }, day: string): Lesson {
  const near = Array.from({ length: 140 }, (_, at) => addDays(day, at - 40)).flatMap(lessonsOf);
  const n = demoGroup(asked).n;
  return near.find(({ id: one }) => one === sessionId) ?? near.find(({ group, date }) => group.n === n && date >= day)!;
}

export function demoClassPlan(asked: { sessionId?: string; group?: string }, now = new Date()) {
  const day = demoDay(now);
  const lesson = lessonFor(asked, day);
  const { group } = lesson;
  const minutes = minutesOf(group.slots[0]!);
  const answers = demoAnswers(group, day);
  const today: ClassDay | null = classDay(answers, lesson.date, minutes);
  const play = today?.kind === "play" ? today : null;
  const started = new Date(lesson.startsAt) <= demoClock(now);
  const view: SessionPlanPageView = {
    session: { id: lesson.id, classTemplateId: id(200 + group.n), startsAt: lesson.startsAt, started, cancelled: false, canMarkBlocks: false },
    plan: null, template: { exists: false, revision: null }, canManageTemplate: true, objectiveOptions: [], libraryAvailable: true,
  };
  return {
    lesson, item: toClass(lesson, day, false), view, disciplines: [SEASON[group.n]!.sport],
    builder: { minutes: play?.minutes ?? minutes, girls: inGroup(group.n).length, ...(play?.builder ? { season: play.builder } : {}) },
    season: { groupName: group.name, group: groupId(group.n), day: today, plays: !competes(answers) },
  };
}

/* A diploma. */

export function demoDiploma(now = new Date()): DiplomaView {
  const level = LEVELS[1]!;
  return {
    passId: id(8171), athleteName: "Lola Ejemplo", academyName: DEMO_ORGANIZATION_NAME, academyLogoUrl: null, templateName: TEMPLATE.name, discipline: TEMPLATE.discipline,
    levelName: level.name, levelPosition: level.position, passedOn: localToIso(addDays(demoDay(now), -40), "12:00").slice(0, 10),
    achievements: level.elements.filter(({ required }) => required).map(({ name, apparatus }) => ({ name, apparatus })),
  };
}
