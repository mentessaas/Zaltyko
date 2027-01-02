/**
 * What the server answers to the app, written by hand: only what its screens
 * use. src/app/api/v1/app/mobile-contract.ts (in the web) does not compile when the
 * server stops sending something that is here.
 */
import type { Leotard } from '../club-design';

export type AttendanceMark = 'present' | 'absent' | 'excused' | 'late';
export type AttendanceStatus = AttendanceMark;
export type ClubRole = 'owner' | 'admin' | 'manager' | 'coach';

/* Who somebody is: GET /api/v1/app/session */

export interface ClubSeat {
  organizationId: string;
  name: string;
  role: string;
  sites: { id: string; name: string; timezone: string }[];
  /** Works with every site at once; otherwise, one at a time. */
  wholeClub: boolean;
  sections: { club: boolean; fees: boolean };
}
export interface FamilySeat {
  academies: { organizationId: string; name: string; athletes: { athleteId: string; name: string }[] }[];
  pays: boolean;
  notices: boolean;
}
export interface AppSession {
  clubs: ClubSeat[];
  family: FamilySeat | null;
}

/* The day: GET /api/v1/app/today */

export interface ClubGymnast {
  /** The enrollment: what a mark is recorded on. */
  id: string;
  athleteId: string;
  name: string;
  trial: boolean;
  mark: AttendanceMark | null;
  recordedAt: string | null;
}
export interface ClubClass {
  id: string;
  today: boolean;
  cancelled: boolean;
  name: string;
  look: Leotard;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationId: string;
  place: string;
  coachNames: string[];
  /** For a coach: somebody else gives it. */
  ofOthers?: boolean;
  gymnasts: ClubGymnast[];
}
export interface ClubPending {
  requests: number;
  request: { name: string; birthYear: number | null; askedBy: string } | null;
  missingLists: number;
  missingListId: string | null;
  owed: { currency: string; families: number; cents: number }[] | null;
}
/** What a club that has just begun needs before its first list. */
export type SetupStep = 'lista' | 'horario';

export interface Today {
  readAt: string;
  timezone: string;
  classes: ClubClass[];
  pending: ClubPending | null;
  /** Only for who can do it. A server from before does not send it. */
  setup?: SetupStep | null;
}

/* The week: GET /api/v1/app/week */

export interface WeekClass {
  id: string;
  classTemplateId: string;
  name: string;
  look: Leotard;
  cancelled: boolean;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationId: string;
  locationName: string;
  coachNames: string[] | null;
  gymnasts: number;
  recorded: number;
  slots: number;
  weekly: boolean;
}
export interface Week {
  from: string;
  today: string;
  readAt: string;
  classes: WeekClass[];
}

/* The club: GET /api/v1/app/club */

export interface Club {
  groups: { groupId: string; name: string; memberCount: number; look: Leotard }[];
  team: { key: string; name: string; role: string | null; you: boolean; groupIds: string[] }[] | null;
  plan: { name: string; gymnasts: number; limit: number | null } | null;
}

/* Gymnasts: GET /api/v1/owner/athletes and /athletes/{id}/record */

interface StoredLeotard {
  color: string | null;
  cut: string | null;
}
export interface AthleteListItem {
  athleteId: string;
  name: string;
  isActive: boolean;
  groups: { groupId: string; name: string; status: 'pending' | 'active' | 'paused' }[];
  adults?: string | null;
  overdue?: { currency: string; cents: number }[] | null;
  classCount: number;
  recentAttendance: { startsAt: string; status: AttendanceStatus }[];
}
export interface AthleteList {
  items: AthleteListItem[];
  total: number;
  page: number;
  pageSize: number;
  groups: { groupId: string; name: string; memberCount: number; leotard: StoredLeotard; look: Leotard | null }[];
  withoutGroup: number;
}
export interface AthleteRecord {
  athlete: { athleteId: string; name: string; isActive: boolean; dateOfBirth?: string | null };
  groups: { groupId: string; name: string; status: 'pending' | 'active' | 'paused'; look: Leotard | null }[];
  classes: {
    enrollmentId: string;
    name: string;
    status: 'pending' | 'trial' | 'active' | 'paused';
    schedule: { weekday: number; startsAt: string; endsAt: string }[];
    fee?: { name: string; amountCents: number; currency: string } | null;
  }[];
  attendance: {
    days: number;
    counts: Record<AttendanceStatus, number>;
    recent: { sessionId: string; className: string; startsAt: string; status: AttendanceStatus }[];
  };
  family?: {
    familyId: string;
    guardians: {
      guardianId: string;
      name: string;
      isPayer: boolean;
      email: string | null;
      phone: string | null;
    }[];
  }[];
  fees?: { items: FamilyPendingFees[] };
  levels:
    | {
        templateId: string;
        name: string;
        currentLevel: string | null;
        overallPercent: number;
        readyToPass: boolean;
        finished: boolean;
      }[]
    | null;
}

/* Fees: GET /api/v1/owner/billing/pending-fees */

export interface PendingCharge {
  chargeId: string;
  athleteId: string | null;
  athleteName: string | null;
  groupIds: string[];
  servicePeriodStart: string;
  /** What it is when it is not the month: «Matrícula 2026-27». */
  name?: string | null;
  dueAt: string;
  overdue: boolean;
  totalCents: number;
  paidCents: number;
  outstandingCents: number;
}
export interface FamilyPendingFees {
  familyId: string;
  payerName: string | null;
  athleteNames: string[];
  currency: string;
  outstandingCents: number;
  overdueCents: number;
  paidCents: number;
  oldestDueAt: string;
  charges: PendingCharge[];
}
export interface PendingFees {
  items: FamilyPendingFees[];
  totals: {
    currency: string;
    families: number;
    overdueFamilies: number;
    outstandingCents: number;
    overdueCents: number;
  }[];
  total: number;
  page: number;
  pageSize: number;
}
/** Only for `feeText`, that the app does not show. */
export type JoinFee =
  | { source: 'hers' | 'group'; amountCents: number; currency: string; classesWithoutFee: number; reason?: undefined }
  | { source: null; reason: string; classesWithoutFee: number };

/* The family: GET /api/v1/app/family, /family/fees and /family/notices */

export interface FamilyPortalAthlete {
  athleteId: string;
  displayName: string;
  visibleSince: string;
}
export interface FamilyScheduleClass {
  enrollmentId: string;
  className: string;
  locationName: string;
  timezone: string;
  status: string;
  startsOn: string;
  weekdays: { isoWeekday: number; startsAtLocal: string; endsAtLocal: string }[];
}
export interface FamilyUpcomingSession {
  sessionId: string;
  className: string;
  locationName: string;
  timezone: string;
  startsAt: string;
  endsAt: string;
  status: 'scheduled' | 'completed' | 'cancelled';
}
export interface FamilyAttendanceEntry {
  recordId: string;
  className: string;
  locationName: string;
  timezone: string;
  sessionId: string;
  sessionStartsAt: string;
  status: AttendanceStatus;
  /** The family said it, not the club: the family can take it back. */
  byFamily: boolean;
}
export interface FamilyAthleteOverview {
  organizationId: string;
  organizationName: string;
  athlete: FamilyPortalAthlete;
  classes: FamilyScheduleClass[];
  upcomingSessions: FamilyUpcomingSession[];
  attendance: FamilyAttendanceEntry[];
}
export interface FamilyFee {
  invoiceId: string;
  reference: string;
  currency: string;
  totalCents: number;
  paidCents: number;
  refundedCents: number;
  pendingCents: number;
  dueAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  label?: string;
}
export interface FamilyAcademyFees {
  organizationId: string;
  organizationName: string;
  timezone: string;
  fees: FamilyFee[];
}
export interface FamilyNotice {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}
export interface FamilyLevel {
  id: string;
  name: string;
  current: boolean;
  elements: { id: string; name: string; state: { status: 'not_started' | 'in_progress' | 'achieved' } }[];
  passed: { id: string; levelName: string; passedOn: string } | null;
}
export interface FamilyHome {
  readAt: string;
  kids: { athleteId: string; name: string; academyName: string }[];
  overview: FamilyAthleteOverview;
  groupName: string | null;
  look: Leotard;
  fees: FamilyAcademyFees | null;
  feeOwners: Readonly<Record<string, string[]>>;
  notices: FamilyNotice[];
  skills: { templates: { template: { id: string; name: string }; levels: FamilyLevel[]; finished: boolean }[] } | null;
  timezone: string;
  missing: ('fees' | 'notices' | 'skills')[];
}
export interface FamilyDiscount {
  name: string;
  percentOff: number;
  /** «2027-01», when it does not begin yet. */
  from: string | null;
}
export interface FamilyInstalments {
  athleteId: string;
  name: string;
  season: string;
  currency: string;
  /** `at`, from 0. */
  coming: { at: number; of: number; dueOn: string; cents: number }[];
}
export interface FamilyFees {
  readAt: string;
  academies: FamilyAcademyFees[];
  /** By academy. What was kept in the phone before 2027 does not have them. */
  discounts?: Readonly<Record<string, FamilyDiscount[]>>;
  coming?: Readonly<Record<string, FamilyInstalments[]>>;
  owners: Readonly<Record<string, string[]>>;
}
export interface FamilyNotices {
  readAt: string;
  academies: {
    organizationId: string;
    organizationName: string;
    timezone: string;
    notices: FamilyNotice[];
  }[];
}
