/**
 * The club of the public demo with the redesigned screens: one site, seven
 * groups and an afternoon that is always at twenty past five, so there is a
 * class on the floor whoever comes and whenever. Everything is made up, with
 * surnames that are words for "sample" (as in demo-fixtures.ts), and nothing
 * here reads a table: only types come from the modules that do.
 */
import { type Leotard, resolveLeotards } from "@/lib/club-ui/design";
import { FIRST_LOOK } from "@/lib/gymnast-avatar/look";
import { isGymnastAvatarFlagOn } from "@/modules/gymnast-avatar/domain/gymnast-avatar";
import {
  buildTemplateProgress,
  type AthleteSkillsView,
  type ElementStatus,
  type FamilySkillsView,
  type LevelPassView,
  type ProgressEntry,
  type TemplateLevelView,
} from "@/modules/skill-levels/domain/skill-levels";
import { STARTER_TEMPLATES } from "@/modules/skill-levels/domain/starter-templates";
import type { AthleteProgressView } from "@/modules/athlete-progress/domain/athlete-progress";
import type { SessionCoachesView } from "@/modules/coach-assignment/domain/coach-assignment";
import type { FamilyHome } from "@/modules/family-portal/application/family-home";
import type { FamilyAcademyFees, FamilyFee } from "@/modules/family-portal/application/family-portal-reads";
import type { AttendanceMark, ClubClass } from "@/modules/owner-dashboard/application/club-day";
import type { ClubPending } from "@/modules/owner-dashboard/application/club-pending";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { MonthFees, PaidFees } from "@/modules/owner-directory/application/club-fees";
import type { AthleteList, AthleteListItem } from "@/modules/owner-directory/application/list-athletes";
import type { FamilyPendingFees, PendingFees } from "@/modules/owner-directory/application/pending-fees";
import type { SearchResult } from "@/modules/owner-directory/application/search";
import type { getClassChoices, WeekClass } from "@/modules/scheduling/application/club-week";

import {
  addDays,
  DEMO_ORGANIZATION_ID,
  DEMO_ORGANIZATION_NAME,
  DEMO_TIMEZONE,
  demoLocalDate,
  localToIso,
} from "./demo-fixtures";
import type { DemoApiResponder } from "./demo-guard";

export const id = (n: number) => `dec10000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const DEMO_SITE = { id: id(1), name: "Sede Centro", timezone: DEMO_TIMEZONE } as const;
export const COACH = {
  ana: { staffProfileId: id(11), name: "Ana" },
  marta: { staffProfileId: id(12), name: "Marta" },
} as const;

/* The stage: a weekday, at 17:20. */

export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** Today or, at the weekend, the Friday before: there is always a class. */
export function demoDay(now = new Date()): string {
  const today = demoLocalDate(now);
  return addDays(today, Math.min(0, 5 - weekdayOf(today)));
}
export const demoClock = (now = new Date()) => new Date(localToIso(demoDay(now), "17:20"));
const dayBefore = (date: string) => addDays(date, weekdayOf(date) === 1 ? -3 : -1);

/* Groups and who is in them. */

export interface Group {
  n: number;
  name: string;
  room: string;
  coach: keyof typeof COACH;
  fee: number;
  size: number;
  age: number;
  slots: ReadonlyArray<readonly [weekday: number, from: string, to: string]>;
}

const every = (days: readonly number[], from: string, to: string) => days.map((day) => [day, from, to] as const);
export const GROUPS: readonly Group[] = [
  {
    n: 1,
    name: "Baby gym",
    room: "Pista 2",
    coach: "ana",
    fee: 3500,
    size: 7,
    age: 4,
    slots: every([1, 3, 5], "16:00", "17:00"),
  },
  {
    n: 2,
    name: "Iniciación",
    room: "Pista 2",
    coach: "ana",
    fee: 4200,
    size: 9,
    age: 6,
    slots: every([2, 4], "16:00", "17:00"),
  },
  {
    n: 3,
    name: "Base 3",
    room: "Pista 1",
    coach: "marta",
    fee: 5500,
    size: 12,
    age: 8,
    slots: every([1, 3, 5], "17:00", "18:30"),
  },
  {
    n: 4,
    name: "Base 5",
    room: "Pista 1",
    coach: "marta",
    fee: 5800,
    size: 10,
    age: 10,
    slots: every([2, 4], "17:00", "18:30"),
  },
  {
    n: 5,
    name: "Rítmica",
    room: "Pista 2",
    coach: "ana",
    fee: 5000,
    size: 9,
    age: 9,
    slots: every([1, 3], "17:30", "19:00"),
  },
  {
    n: 6,
    name: "Conjunto",
    room: "Pista 2",
    coach: "ana",
    fee: 6500,
    size: 6,
    age: 12,
    slots: every([2, 4, 5], "17:30", "19:30"),
  },
  {
    n: 7,
    name: "Nivel 7",
    room: "Pista 1",
    coach: "marta",
    fee: 7200,
    size: 8,
    age: 13,
    slots: every([1, 2, 3, 4, 5], "18:30", "20:30"),
  },
];
export const groupId = (n: number) => id(100 + n);
const LOOKS = resolveLeotards(GROUPS.map(({ n }) => ({ id: groupId(n) })));
export const lookOf = (n: number): Leotard => LOOKS.get(groupId(n))!;

const FIRST = [
  "Lucía",
  "Martina",
  "Vera",
  "Noa",
  "Irene",
  "Carla",
  "Alba",
  "Sofía",
  "Paula",
  "Emma",
  "Julia",
  "Marta",
  "Aitana",
  "Nora",
  "Elena",
  "Claudia",
  "Valeria",
  "Lola",
  "Inés",
  "Mía",
  "Triana",
  "Abril",
  "Daniela",
  "Candela",
  "Olivia",
  "Leire",
  "Gala",
  "Chloe",
  "Ariadna",
  "Jimena",
  "Laia",
  "Adriana",
  "Rocío",
  "Bruna",
  "Celia",
  "Ainhoa",
];
const SURNAMES = [
  "Ejemplo",
  "Muestra",
  "Prueba",
  "Ensayo",
  "Boceto",
  "Maqueta",
  "Modelo",
  "Esbozo",
  "Borrador",
  "Simulacro",
  "Tanteo",
];
const ADULTS = ["Laura", "Carmen", "Raquel", "Sergio", "Elisa", "Pablo", "Nuria", "Beatriz", "Javier", "Silvia"];

export interface Gymnast {
  i: number;
  athleteId: string;
  givenName: string;
  familyName: string;
  name: string;
  group: Group;
  familyId: string;
  adult: string;
  born: string;
}

/** The two sisters whose family the demo shows: one in Base 3 and one in Iniciación. */
const SISTERS = { big: 17, small: 8 } as const;

export const GYMNASTS: readonly Gymnast[] = GROUPS.flatMap((group) => Array.from({ length: group.size }, () => group)).map(
  (group, i) => {
    const small = i === SISTERS.small;
    const familyName =
      i === SISTERS.big || small ? "Ejemplo" : SURNAMES[(i * 4 + Math.floor(i / FIRST.length)) % SURNAMES.length]!;
    const givenName = FIRST[i % FIRST.length]!;
    const year = Number(demoLocalDate(new Date()).slice(0, 4)) - group.age - (i % 2);
    return {
      i,
      athleteId: id(1000 + i),
      givenName,
      familyName,
      name: `${givenName} ${familyName}`,
      group,
      familyId: id(3000 + (small ? SISTERS.big : i)),
      adult: `${ADULTS[(small ? SISTERS.big : i) % ADULTS.length]} ${familyName}`,
      born: `${year}-${String((i % 12) + 1).padStart(2, "0")}-${String(((i * 7) % 27) + 1).padStart(2, "0")}`,
    };
  }
);
export const inGroup = (n: number) =>
  GYMNASTS.filter(({ group }) => group.n === n).sort((a, b) => a.name.localeCompare(b.name, "es"));
const enrollmentId = ({ i }: Gymnast) => id(5000 + i);

/* Classes. */

export interface Lesson {
  id: string;
  group: Group;
  date: string;
  startsAt: string;
  endsAt: string;
}

/** Every screen asks for the same few weeks again and again, and working out the hour of a place is slow. */
const LESSONS = new Map<string, Lesson[]>();
export function lessonsOf(date: string): Lesson[] {
  const known = LESSONS.get(date);
  if (known) return known;
  const lessons = GROUPS.flatMap((group) =>
    group.slots
      .filter(([weekday]) => weekday === weekdayOf(date))
      .map(([, from, to]) => ({
        id: id(1_000_000 + Math.round(Date.parse(date) / 86_400_000) * 10 + group.n),
        group,
        date,
        startsAt: localToIso(date, from),
        endsAt: localToIso(date, to),
      }))
  ).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  LESSONS.set(date, lessons);
  return lessons;
}

/** Mostly present, with the odd absence: always the same one for the same class. */
export function markOf(gymnast: Gymnast, lesson: Lesson): AttendanceMark {
  const key = (gymnast.i * 7 + lesson.group.n * 3 + Number(lesson.date.slice(8))) % 13;
  return key === 0 ? "absent" : key === 1 ? "excused" : key === 2 ? "late" : "present";
}

export function toClass(lesson: Lesson, day: string, taken: boolean): ClubClass {
  const { group } = lesson;
  return {
    id: lesson.id,
    today: lesson.date === day,
    cancelled: false,
    name: group.name,
    look: lookOf(group.n),
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    timezone: DEMO_TIMEZONE,
    locationId: DEMO_SITE.id,
    place: group.room,
    coachNames: [COACH[group.coach].name],
    gymnasts: inGroup(group.n).map((gymnast, at) => ({
      id: enrollmentId(gymnast),
      athleteId: gymnast.athleteId,
      name: gymnast.name,
      trial: group.n === 3 && at === 4,
      mark: taken ? markOf(gymnast, lesson) : null,
      recordedAt: taken ? lesson.startsAt : null,
    })),
  };
}

/** The last class of the day before, whose list nobody took. */
const forgotten = (day: string) => lessonsOf(dayBefore(day)).at(-1)!;

export function demoClubDay(now = new Date()): ClubClass[] {
  const day = demoDay(now);
  const clock = demoClock(now).toISOString();
  return [
    toClass(forgotten(day), day, false),
    ...lessonsOf(day).map((lesson) => toClass(lesson, day, Date.parse(lesson.endsAt) <= Date.parse(clock))),
  ];
}

export function demoClubPending(now = new Date()): ClubPending {
  const { totals } = demoClubFees(now).pending;
  return {
    requests: 1,
    request: { name: "Vega", birthYear: Number(demoDay(now).slice(0, 4)) - 7, askedBy: "Teresa Muestra" },
    missingLists: 1,
    missingListId: forgotten(demoDay(now)).id,
    owed: totals.map((line) => ({ currency: line.currency, families: line.overdueFamilies, cents: line.overdueCents })),
  };
}

export function demoClubWeek(from: string, now = new Date()): WeekClass[] {
  const clock = demoClock(now).getTime();
  const missed = forgotten(demoDay(now)).id;
  return Array.from({ length: 7 }, (_, index) => addDays(from, index)).flatMap((date) =>
    lessonsOf(date).map(({ id: lessonId, group, startsAt, endsAt }) => ({
      id: lessonId,
      classTemplateId: id(200 + group.n),
      name: group.name,
      look: lookOf(group.n),
      cancelled: false,
      startsAt,
      endsAt,
      timezone: DEMO_TIMEZONE,
      locationId: DEMO_SITE.id,
      locationName: DEMO_SITE.name,
      coachNames: [COACH[group.coach].name],
      gymnasts: group.size,
      recorded: Date.parse(endsAt) <= clock && lessonId !== missed ? group.size : 0,
      slots: group.slots.length,
      weekly: true,
    }))
  );
}

export function demoClassChoices(): Awaited<ReturnType<typeof getClassChoices>> {
  return {
    groups: GROUPS.map((group) => ({
      groupId: groupId(group.n),
      name: group.name,
      locationId: DEMO_SITE.id,
      capacity: group.size + 3,
      memberCount: group.size,
      look: lookOf(group.n),
    })),
    coaches: { [DEMO_SITE.id]: Object.values(COACH) },
  };
}

/* Fees. */

/** Who still owes this month's fee, and whether its date is past. The rest have paid. */
export const OWES: ReadonlyMap<number, boolean> = new Map([
  [SISTERS.big, true],
  [SISTERS.small, true],
  [40, true],
  [4, false],
  [34, false],
  [50, false],
  [55, false],
]);

export interface DemoFeeFilters {
  groupId?: string;
  paid?: boolean;
}

export function demoClubFees(now = new Date(), { groupId: only }: DemoFeeFilters = {}) {
  const day = demoDay(now);
  const month = `${day.slice(0, 7)}-01`;
  const charge = (gymnast: Gymnast) => {
    const overdue = OWES.get(gymnast.i)!;
    return {
      chargeId: id(7000 + gymnast.i),
      invoiceReference: `CE-${month.slice(0, 7)}-${String(gymnast.i + 1).padStart(3, "0")}`,
      athleteId: gymnast.athleteId,
      athleteName: gymnast.name,
      groupIds: [groupId(gymnast.group.n)],
      locationId: DEMO_SITE.id,
      servicePeriodStart: month,
      dueAt: localToIso(addDays(day, overdue ? -12 : 5), "23:59"),
      overdue,
      totalCents: gymnast.group.fee,
      paidCents: 0,
      outstandingCents: gymnast.group.fee,
    };
  };
  const families = new Map<string, FamilyPendingFees>();
  for (const gymnast of GYMNASTS.filter(({ i }) => OWES.has(i))) {
    const mine = charge(gymnast);
    const known = families.get(gymnast.familyId);
    families.set(gymnast.familyId, {
      familyId: gymnast.familyId,
      payerName: gymnast.adult,
      athleteNames: [...(known?.athleteNames ?? []), gymnast.name],
      currency: "EUR",
      outstandingCents: (known?.outstandingCents ?? 0) + mine.outstandingCents,
      overdueCents: (known?.overdueCents ?? 0) + (mine.overdue ? mine.outstandingCents : 0),
      paidCents: 0,
      oldestDueAt: mine.dueAt,
      charges: [...(known?.charges ?? []), mine],
    });
  }
  const all = [...families.values()].sort((a, b) => a.oldestDueAt.localeCompare(b.oldestDueAt));
  const shown = only ? all.filter(({ charges }) => charges.some(({ groupIds }) => groupIds.includes(only))) : all;
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const pending: PendingFees = {
    items: shown,
    totals: [
      {
        currency: "EUR",
        families: all.length,
        overdueFamilies: all.filter(({ overdueCents }) => overdueCents > 0).length,
        outstandingCents: sum(all.map(({ outstandingCents }) => outstandingCents)),
        overdueCents: sum(all.map(({ overdueCents }) => overdueCents)),
      },
    ],
    total: shown.length,
    page: 1,
    pageSize: 100,
  };
  const havePaid = GYMNASTS.filter(({ i, group }) => !OWES.has(i) && (!only || groupId(group.n) === only));
  const paid: PaidFees = {
    items: havePaid.map((gymnast) => ({
      familyId: gymnast.familyId,
      payerName: gymnast.adult,
      athletes: [{ athleteId: gymnast.athleteId, name: gymnast.name, groupIds: [groupId(gymnast.group.n)] }],
      currency: "EUR",
      paidCents: gymnast.group.fee,
      lastPaidAt: localToIso(addDays(day, -(gymnast.i % 6) - 1), "18:10"),
    })),
    total: havePaid.length,
    page: 1,
    pageSize: 100,
  };
  const left = pending.totals[0]!.outstandingCents;
  const billed = sum(GYMNASTS.map(({ group }) => group.fee));
  const monthFees: MonthFees = {
    month,
    ahead: null,
    totals: [{ currency: "EUR", billedCents: billed, collectedCents: billed - left }],
    groups: GROUPS.map((group) => {
      const owing = inGroup(group.n).filter(({ i }) => OWES.has(i)).length;
      return {
        groupId: groupId(group.n),
        currency: "EUR",
        outstandingCents: owing * group.fee,
        charges: group.size,
        paid: group.size - owing,
      };
    }),
  };
  return {
    pending,
    paid,
    month: monthFees,
    groups: GROUPS.map(({ n, name }) => ({ groupId: groupId(n), name, look: lookOf(n) })),
    reminders: {
      more: false,
      of: Object.fromEntries(
        all.flatMap(({ charges }) =>
          charges.map(({ chargeId, overdue }) => [chargeId, { can: overdue, why: null, last: null }])
        )
      ),
    },
  };
}

/* Gymnasts. */

export const lastLessons = (gymnast: Gymnast, now: Date) => {
  const day = demoDay(now);
  return Array.from({ length: 40 }, (_, back) => addDays(day, -back - 1))
    .flatMap((date) => lessonsOf(date).filter(({ group }) => group.n === gymnast.group.n))
    .slice(0, 8);
};

const listItem = (gymnast: Gymnast, now: Date): AthleteListItem => ({
  athleteId: gymnast.athleteId,
  name: gymnast.name,
  givenName: gymnast.givenName,
  familyName: gymnast.familyName,
  dateOfBirth: gymnast.born,
  isActive: true,
  groups: [
    {
      groupId: groupId(gymnast.group.n),
      name: gymnast.group.name,
      locationId: DEMO_SITE.id,
      status: "active",
      leotard: { color: null, cut: null },
    },
  ],
  adults: gymnast.adult,
  overdue: OWES.get(gymnast.i) ? [{ currency: "EUR", cents: gymnast.group.fee }] : null,
  classCount: 1,
  recentAttendance: lastLessons(gymnast, now).map((lesson) => ({
    startsAt: lesson.startsAt,
    status: markOf(gymnast, lesson),
  })),
});

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const matches = (text: string, q: string) =>
  plain(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => plain(text).includes(word));

export function demoAthleteList(
  filters: { q?: string | null; groupId?: string | null; archived?: boolean } = {},
  now = new Date()
): AthleteList {
  const found = filters.archived
    ? []
    : GYMNASTS.filter(
        ({ name, adult, group }) =>
          (!filters.groupId || filters.groupId === groupId(group.n)) &&
          (!filters.q || matches(`${name} ${adult}`, filters.q))
      ).sort((a, b) => a.name.localeCompare(b.name, "es"));
  return {
    items: found.map((gymnast) => listItem(gymnast, now)),
    total: found.length,
    page: 1,
    pageSize: 100,
    groups: GROUPS.map((group) => ({
      groupId: groupId(group.n),
      name: group.name,
      locationId: DEMO_SITE.id,
      memberCount: group.size,
      leotard: { color: null, cut: null },
      look: lookOf(group.n),
    })),
    withoutGroup: 0,
  };
}

/* Levels: the sample programme any club can start from. */

const PROGRAMME = STARTER_TEMPLATES[0]!;
export const TEMPLATE = {
  id: id(60),
  name: "Programa del club",
  discipline: PROGRAMME.discipline,
  description: null,
  archived: false,
};
export const LEVELS: TemplateLevelView[] = PROGRAMME.levels.map((level, position) => ({
  id: id(61 + position),
  position: position + 1,
  name: level.name,
  description: null,
  elements: level.elements.map((element, at) => ({
    id: id(6000 + position * 100 + at),
    name: element.name,
    apparatus: element.apparatus,
    description: null,
    required: element.required ?? true,
  })),
}));

/** The older the group, the further: some levels passed and half of the next one. */
function progressOf(gymnast: Gymnast, now: Date) {
  const at = Math.min(Math.floor(gymnast.group.n / 2), LEVELS.length - 1);
  const entry = (status: ElementStatus): ProgressEntry => ({
    status,
    achievedOn: null,
    evaluatedByName: null,
    evaluatedAt: null,
  });
  const progress = new Map<string, ProgressEntry>();
  LEVELS.forEach((level, position) =>
    level.elements.forEach((element, index) => {
      if (position < at) progress.set(element.id, entry("achieved"));
      else if (position === at && (index + gymnast.i) % 5 < 3) progress.set(element.id, entry("achieved"));
      else if (position === at && (index + gymnast.i) % 5 === 3) progress.set(element.id, entry("in_progress"));
    })
  );
  const passes: LevelPassView[] = LEVELS.slice(0, at).map((level, position) => ({
    id: id(8000 + gymnast.i * 10 + position),
    levelId: level.id,
    levelName: level.name,
    levelPosition: level.position,
    passedOn: addDays(demoDay(now), -40 * (at - position)),
    passedByName: null,
  }));
  return buildTemplateProgress({ template: TEMPLATE, levels: LEVELS, progress, passes });
}

export const find = (athleteId: string) => GYMNASTS.find((gymnast) => gymnast.athleteId === athleteId);

function demoRecord(gymnast: Gymnast, now: Date): AthleteRecord {
  const { group } = gymnast;
  const lessons = lastLessons(gymnast, now);
  const track = progressOf(gymnast, now);
  const fees = demoClubFees(now).pending.items.filter(({ familyId }) => familyId === gymnast.familyId);
  const marks = lessons.map((lesson) => markOf(gymnast, lesson));
  const count = (mark: AttendanceMark) => marks.filter((value) => value === mark).length;
  return {
    athlete: {
      athleteId: gymnast.athleteId,
      name: gymnast.name,
      givenName: gymnast.givenName,
      familyName: gymnast.familyName,
      isActive: true,
      dateOfBirth: gymnast.born,
    },
    groups: [
      {
        membershipId: id(4000 + gymnast.i),
        groupId: groupId(group.n),
        name: group.name,
        locationId: DEMO_SITE.id,
        status: "active",
        startsOn: `${Number(demoDay(now).slice(0, 4)) - 1}-09-15`,
        leotard: { color: null, cut: null },
        look: lookOf(group.n),
      },
    ],
    classes: [
      {
        enrollmentId: enrollmentId(gymnast),
        classTemplateId: id(200 + group.n),
        name: group.name,
        locationId: DEMO_SITE.id,
        status: "active",
        startsOn: `${Number(demoDay(now).slice(0, 4)) - 1}-09-15`,
        schedule: group.slots.map(([weekday, startsAt, endsAt]) => ({ weekday, startsAt, endsAt })),
        fee: { name: group.name, amountCents: group.fee, currency: "EUR" },
      },
    ],
    attendance: {
      days: 90,
      counts: { present: count("present"), absent: count("absent"), excused: count("excused"), late: count("late") },
      recent: lessons.map((lesson, index) => ({
        sessionId: lesson.id,
        className: group.name,
        startsAt: lesson.startsAt,
        status: marks[index]!,
      })),
    },
    family: [
      {
        familyId: gymnast.familyId,
        guardians: [
          {
            guardianId: id(3500 + gymnast.i),
            name: gymnast.adult,
            relationship: "parent",
            isPayer: true,
            email: null,
            phone: null,
          },
        ],
      },
    ],
    fees: { items: fees, totals: [] },
    levels: [
      {
        templateId: TEMPLATE.id,
        name: TEMPLATE.name,
        discipline: TEMPLATE.discipline,
        currentLevel: track.levels.find(({ id: level }) => level === track.currentLevelId)?.name ?? null,
        overallPercent: track.overallPercent,
        readyToPass: track.readyToPass,
        finished: track.finished,
      },
    ],
  };
}

const demoSkills = (gymnast: Gymnast, now: Date): AthleteSkillsView => ({
  athlete: { id: gymnast.athleteId, name: gymnast.name, archived: false },
  canWrite: true,
  readOnly: false,
  templates: [progressOf(gymnast, now)],
  availableTemplates: [],
});

const demoProgress = (gymnast: Gymnast, now: Date): AthleteProgressView => ({
  athlete: { id: gymnast.athleteId, name: gymnast.name, archived: false },
  objectives: [],
  observations: [
    {
      id: id(9000 + gymnast.i),
      body: "Muy bien en suelo. El próximo día, repasar la entrada en barra.",
      visibility: "team",
      observedOn: dayBefore(demoDay(now)),
      sessionId: null,
      objectiveId: null,
      authorName: COACH[gymnast.group.coach].name,
      createdAt: demoClock(now).toISOString(),
      updatedAt: demoClock(now).toISOString(),
      revision: 1,
      canEdit: false,
    },
  ],
  moreObjectives: false,
  moreObservations: false,
  canWrite: true,
});

function demoSearch(q: string): SearchResult[] {
  const people = GYMNASTS.filter(({ name }) => matches(name, q)).slice(0, 6);
  const adults = GYMNASTS.filter(({ adult }) => matches(adult, q)).slice(0, 4);
  return [
    ...people.map((gymnast) => ({
      type: "athlete" as const,
      id: gymnast.athleteId,
      title: gymnast.name,
      detail: gymnast.group.name,
      look: lookOf(gymnast.group.n),
    })),
    ...adults.map((gymnast) => ({
      type: "guardian" as const,
      id: id(3500 + gymnast.i),
      title: gymnast.adult,
      detail: gymnast.name,
      athleteId: gymnast.athleteId,
    })),
    ...GROUPS.filter(({ name }) => matches(name, q)).map(({ n, name }) => ({
      type: "group" as const,
      id: groupId(n),
      title: name,
      detail: DEMO_SITE.name,
      look: lookOf(n),
    })),
  ];
}

/* What the family sees. */

export const DEMO_FAMILY = [SISTERS.big, SISTERS.small].map((i) => GYMNASTS[i]!.athleteId);

export function demoFamilyFeeList(now = new Date()): FamilyAcademyFees {
  const day = demoDay(now);
  const fee = (gymnast: Gymnast, back: number): FamilyFee => {
    const month = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 - back, 1))
      .toISOString()
      .slice(0, 10);
    const open = back === 0;
    return {
      invoiceId: id(7000 + back * 100 + gymnast.i),
      reference: `CE-${month.slice(0, 7)}-${String(gymnast.i + 1).padStart(3, "0")}`,
      status: open ? "issued" : "paid",
      currency: "EUR",
      totalCents: gymnast.group.fee,
      paidCents: open ? 0 : gymnast.group.fee,
      refundedCents: 0,
      pendingCents: open ? gymnast.group.fee : 0,
      dueAt: localToIso(open ? addDays(day, -12) : addDays(month, 9), "23:59"),
      periodStart: month,
      periodEnd: addDays(month, 27),
    };
  };
  const sisters = DEMO_FAMILY.map((athleteId) => find(athleteId)!);
  return {
    organizationId: DEMO_ORGANIZATION_ID,
    organizationName: DEMO_ORGANIZATION_NAME,
    timezone: DEMO_TIMEZONE,
    fees: [0, 1, 2].flatMap((back) => sisters.map((gymnast) => fee(gymnast, back))),
  };
}

export const demoFeeOwners = (now = new Date()): Record<string, string[]> =>
  Object.fromEntries(
    demoFamilyFeeList(now).fees.map(({ invoiceId }, index) => [invoiceId, [find(DEMO_FAMILY[index % 2]!)!.name]])
  );

export function demoFamilyHome(athleteId: string, now = new Date()): FamilyHome | null {
  const gymnast = DEMO_FAMILY.includes(athleteId) ? find(athleteId) : undefined;
  if (!gymnast) return null;
  const day = demoDay(now);
  const { group } = gymnast;
  const mine = ({ group: other }: Lesson) => other.n === group.n;
  const place = { className: group.name, locationName: DEMO_SITE.name, timezone: DEMO_TIMEZONE };
  const skills: FamilySkillsView = {
    athleteName: gymnast.name,
    academyName: DEMO_ORGANIZATION_NAME,
    templates: [progressOf(gymnast, now)],
  };
  return {
    kids: DEMO_FAMILY.map((kid) => ({ athleteId: kid, name: find(kid)!.name, academyName: DEMO_ORGANIZATION_NAME })),
    overview: {
      organizationId: DEMO_ORGANIZATION_ID,
      organizationName: DEMO_ORGANIZATION_NAME,
      athlete: { athleteId, displayName: gymnast.name, visibleSince: `${Number(day.slice(0, 4)) - 1}-09-15` },
      classes: [
        {
          enrollmentId: enrollmentId(gymnast),
          classTemplateId: id(200 + group.n),
          ...place,
          status: "active",
          startsOn: `${Number(day.slice(0, 4)) - 1}-09-15`,
          endsOn: null,
          weekdays: group.slots.map(([isoWeekday, startsAtLocal, endsAtLocal]) => ({
            isoWeekday,
            startsAtLocal,
            endsAtLocal,
          })),
        },
      ],
      upcomingSessions: Array.from({ length: 14 }, (_, ahead) => addDays(day, ahead)).flatMap((date) =>
        lessonsOf(date)
          .filter(mine)
          .filter(({ endsAt }) => new Date(endsAt) > demoClock(now))
          .map(({ id: sessionId, startsAt, endsAt }) => ({
            sessionId,
            ...place,
            startsAt,
            endsAt,
            status: "scheduled" as const,
          }))
      ),
      attendance: lastLessons(gymnast, now).map((lesson) => ({
        recordId: lesson.id,
        sessionId: lesson.id,
        byFamily: false,
        ...place,
        sessionStartsAt: lesson.startsAt,
        status: markOf(gymnast, lesson),
      })),
    },
    groupName: group.name,
    look: lookOf(group.n),
    // The big sister has made hers; the little one has not yet.
    avatar: isGymnastAvatarFlagOn()
      ? { look: gymnast.i === SISTERS.big ? { ...FIRST_LOOK, hair: "trenzas", glasses: "redondas" } : null, shownToClub: false }
      : null,
    fees: demoFamilyFeeList(now),
    feeOwners: demoFeeOwners(now),
    notices: [
      {
        id: id(9900),
        kind: "manual",
        title: "Este viernes, puertas abiertas",
        body: "Las familias pueden entrar a ver la última media hora de cada clase.",
        createdAt: localToIso(dayBefore(day), "19:40"),
        readAt: null,
      },
    ],
    skills,
    // It would be sent to nobody.
    canTell: false,
    timezone: DEMO_TIMEZONE,
    missing: [],
  };
}

/* What the screens ask for while they are used, answered in the browser. */

const ok = (data: unknown) => ({ ok: true, data });
const read =
  (pattern: RegExp, answer: (match: RegExpExecArray, params: URLSearchParams) => unknown): DemoApiResponder =>
  ({ pathname, searchParams }) => {
    const match = pattern.exec(pathname);
    const data = match ? answer(match, searchParams) : undefined;
    return data === undefined ? undefined : ok(data);
  };
const ofGymnast = (part: string, answer: (gymnast: Gymnast, now: Date) => unknown) =>
  read(new RegExp(`^/api/v1/owner/athletes/([^/]+)/${part}$`), ([, athleteId]) => {
    const gymnast = find(athleteId!);
    return gymnast && answer(gymnast, new Date());
  });

export const demoClubResponders: readonly DemoApiResponder[] = [
  read(/^\/api\/v1\/owner\/athletes$/, (_, params) =>
    demoAthleteList({
      q: params.get("q"),
      groupId: params.get("groupId"),
      archived: params.get("status") === "archived",
    })
  ),
  ofGymnast("record", demoRecord),
  ofGymnast("skills", demoSkills),
  ofGymnast("progress", demoProgress),
  read(/^\/api\/v1\/owner\/search$/, (_, params) => ({ items: demoSearch(params.get("q") ?? "") })),
  read(/^\/api\/v1\/owner\/sessions\/([^/]+)\/coaches$/, ([, sessionId]): SessionCoachesView | undefined => {
    const group = GROUPS.find(({ n }) => sessionId!.endsWith(String(n)));
    return (
      group && {
        sessionId: sessionId!,
        classTemplateId: id(200 + group.n),
        locationId: DEMO_SITE.id,
        coaches: [COACH[group.coach]],
        titulars: [COACH[group.coach]],
        substitution: null,
        eligible: Object.values(COACH),
        canWrite: true,
        assignedToViewer: false,
      }
    );
  }),
];

/** The one thing that can be tried from a record: it is marked on screen and nowhere else. */
export const DEMO_PRACTICE: ReadonlyMap<string, unknown> = new Map([
  ["/api/v1/owner/skill-evaluations", ok({ id: id(1), revision: 1, replayed: false, changed: 1, unchanged: 0 })],
]);
