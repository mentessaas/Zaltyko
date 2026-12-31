import type { Leotard } from "@/lib/club-ui/design";
import type { Course } from "@/modules/club-rules/domain/course";
import type { ClubSport } from "@/modules/club-rules/domain/rules";

import type { AdviceId } from "./advice-ids";

/**
 * What the club has written down in Zaltyko and the advice is worked out from. It never leaves the server: the screen gets only the
 * advice itself. Days are those of the club ("2027-01-11").
 */
export type Day = string;

export interface WeekGroup {
  id: string;
  name: string;
  look: Leotard;
  /** Null when nobody has said how many fit. */
  capacity: number | null;
  taken: number;
  /** Places that are not free though nobody trains in them yet: offered, accepted or waited for by families that booked by themselves. */
  kept?: number;
  /** A month, in cents and in the currency of the club. */
  fee: number | null;
  slots: ReadonlyArray<{ day: number; time: string }>;
  /** The next class that is in the timetable from tomorrow on: holidays are not in it. */
  next: { day: Day; time: string } | null;
  coaches: readonly string[];
  /** Nobody starts in a group that competes: they get there from the others. */
  competes: boolean;
  /** Null when nobody has said it: «artística» alone may be the one of women or the one of men. */
  sport: ClubSport | null;
}

export interface WeekGymnast {
  id: string;
  /** As here in every name: what she is called, whole («María José») and without surnames. */
  name: string;
  born: Day | null;
  family: string | null;
  guardian: string | null;
  phone: string | null;
  /** Her place is kept for her and nobody expects her in class: an injury, some months away. */
  paused: boolean;
  /** The one she is in, or the last one she was in. */
  group: string | null;
  from: Day;
  /** The day she left the club. A change of group is not leaving. */
  to: Day | null;
  /** The last classes, in order. */
  seen: ReadonlyArray<{ day: Day; here: boolean; excused: boolean }>;
}

export interface WeekRequest {
  id: string;
  asks: string;
  phone: string | null;
  email: string | null;
  gymnast: string;
  year: number | null;
  on: Day;
  /** Null while nobody has answered. */
  answered: Day | null;
}

export interface WeekDebt {
  family: string;
  payer: string | null;
  /** Of who pays, and of nobody else in the family. */
  phone: string | null;
  gymnasts: readonly string[];
  cents: number;
  /** The oldest due day that is past. */
  since: Day;
  /** "2026-11" of each fee. */
  months: readonly string[];
  /** What is late and is not a month: «Matrícula 2026-27». */
  things?: readonly string[];
  group: string | null;
}

/** What she said of a piece of advice. `about` is what it was about: gymnasts, requests, families, a group. */
export interface WeekMark {
  advice: string;
  state: "done" | "later";
  about: readonly string[];
  on: Day;
}

export interface ClubFacts {
  today: Day;
  club: string;
  /** Who signs the messages. */
  director: string | null;
  country: string;
  /** Null when nobody knows it: nothing that depends on the course is said. */
  course: Course | null;
  /** The advice this club does not want. */
  off: readonly AdviceId[];
  currency: string;
  /** There are classes in the next seven days: in the holidays nobody is missing. */
  open: boolean;
  groups: readonly WeekGroup[];
  gymnasts: readonly WeekGymnast[];
  /** Null when the club cannot get them. */
  requests: readonly WeekRequest[] | null;
  /** The address to ask for a trial, or null if it is not on. */
  link: string | null;
  debts: readonly WeekDebt[];
  /** Lists of the last seven days that nobody took. */
  lists: { count: number; id: string | null; name: string | null };
  marks: readonly WeekMark[];
}
