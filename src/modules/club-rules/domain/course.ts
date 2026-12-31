/**
 * The course of a club: the months in which it begins and ends, and the one in which it asks who goes on. Every country has its own, and
 * any club may have another. Pure: the same on the screen and in the server. Months go from 1 to 12, days are "2027-01-11".
 */
export interface Course {
  start: number;
  end: number;
  ask: number;
}

/** What Zaltyko took for everybody until there were rules, and what the enrolment still uses for a club that has not said anything. */
export const SPANISH_COURSE: Course = { start: 9, end: 6, ask: 5 };

/**
 * What is proposed in each country, only where the days of its schools were read (docs/producto/reglas-del-club.md). When to ask is ours.
 * A country that is not here gets no course: the club is asked for it, and it never gets the one of Spain.
 */
const COURSES: ReadonlyMap<string, Course> = new Map([
  ["ES", SPANISH_COURSE],
  ["MX", { start: 9, end: 7, ask: 6 }],
  ["CL", { start: 3, end: 12, ask: 11 }],
  ["AR", { start: 3, end: 12, ask: 11 }],
]);
export const courseOfCountry = (country: string): Course | null => COURSES.get(country.toUpperCase()) ?? null;

export const MONTH_WORDS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;
/** Any number of months away: 0 is December, 13 is January. */
const wrap = (month: number) => ((((month - 1) % 12) + 12) % 12) + 1;
export const monthWord = (month: number): string => MONTH_WORDS[wrap(month) - 1]!;

const monthOf = (day: string) => Number(day.slice(5, 7));
/** Months since the one it begins in: 0 is the first. */
const since = (month: number, { start }: Course) => (((month - start) % 12) + 12) % 12;
export const lengthOf = (course: Course): number => since(course.end, course) + 1;
/** Which month of the course it is, from 0, or null in the holidays. */
export function monthOfCourse(day: string, course: Course): number | null {
  const month = since(monthOf(day), course);
  return month < lengthOf(course) ? month : null;
}
/** Months of fees that are left of this course, or the whole of the next one in the holidays. */
export const monthsLeft = (day: string, course: Course): number => lengthOf(course) - (monthOfCourse(day, course) ?? 0);

/** The first day of a month so many away from the first one of `year`. */
const firstOf = (year: number, month: number) => `${year + Math.floor((month - 1) / 12)}-${String(wrap(month)).padStart(2, "0")}-01`;
export interface Season {
  /** Whoever was in the club before this day was already here last season. It is a month before the course, when a club takes its enrolments. */
  from: string;
  /** What is charged from this day on is already of this season: clubs renew before the holidays. */
  opens: string;
  /** «2026-27», or «2027» when it begins and ends in the same year. */
  name: string;
}
export function seasonOf(day: string, course: Course): Season {
  const year = Number(day.slice(0, 4));
  const first = [year + 1, year, year - 1].find((one) => firstOf(one, course.start - 1) <= day)!;
  return {
    from: firstOf(first, course.start - 1),
    opens: firstOf(first, course.start - 3),
    name: course.end < course.start ? `${first}-${String((first + 1) % 100).padStart(2, "0")}` : String(first),
  };
}
