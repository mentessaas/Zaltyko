/**
 * The sample club inside the app of the phones: what its server would answer, with no server. `mobile/tools/sync-demo.mjs`
 * makes one file of this for the app; nothing in the web uses it.
 */
import type * as App from "../../../mobile/lib/club/contracts";

import {
  DEMO_FAMILY,
  DEMO_SITE,
  demoAthleteList,
  demoClock,
  demoClubDay,
  demoClubFees,
  demoClubPending,
  demoClubResponders,
  demoClubWeek,
  demoDay,
  demoFamilyFeeList,
  demoFamilyHome,
  demoFeeOwners,
} from "./demo-club";
import { addDays, DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME, DEMO_TIMEZONE } from "./demo-fixtures";

export { demoClock };

const session = (): App.AppSession => ({
  clubs: [
    {
      organizationId: DEMO_ORGANIZATION_ID,
      name: DEMO_ORGANIZATION_NAME,
      role: "owner",
      sites: [{ ...DEMO_SITE }],
      wholeClub: true,
      sections: { club: true, fees: true },
    },
  ],
  family: {
    academies: [
      {
        organizationId: DEMO_ORGANIZATION_ID,
        name: DEMO_ORGANIZATION_NAME,
        athletes: DEMO_FAMILY.map((athleteId) => ({ athleteId, name: demoFamilyHome(athleteId)!.overview.athlete.displayName })),
      },
    ],
    pays: true,
    notices: true,
  },
});

const today = (now: Date): App.Today => ({
  readAt: demoClock(now).toISOString(),
  timezone: DEMO_TIMEZONE,
  classes: demoClubDay(now),
  pending: demoClubPending(now),
});

function week(now: Date, date?: string): App.Week {
  const day = date ?? demoDay(now);
  const from = addDays(day, 1 - (new Date(`${day}T12:00:00Z`).getUTCDay() || 7));
  return { from, today: demoDay(now), readAt: demoClock(now).toISOString(), classes: demoClubWeek(from, now) };
}

const club = (now: Date): App.Club => {
  const { groups, total } = demoAthleteList({}, now);
  return {
    groups: groups.map(({ groupId, name, memberCount, look }) => ({ groupId, name, memberCount, look: look! })),
    team: ["Ana", "Marta"].map((name) => ({
      key: name,
      name,
      role: "coach",
      you: false,
      groupIds: groups.filter((_, at) => (name === "Marta") === [2, 3, 6].includes(at)).map(({ groupId }) => groupId),
    })),
    plan: { name: "Club", gymnasts: total, limit: null },
  };
};

const family = (now: Date, athleteId: string): App.FamilyHome | undefined => {
  const home = demoFamilyHome(athleteId, now);
  return home ? { ...home, readAt: demoClock(now).toISOString() } : undefined;
};
const notices = (now: Date): App.FamilyNotices => ({
  readAt: demoClock(now).toISOString(),
  academies: [
    {
      organizationId: DEMO_ORGANIZATION_ID,
      organizationName: DEMO_ORGANIZATION_NAME,
      timezone: DEMO_TIMEZONE,
      notices: demoFamilyHome(DEMO_FAMILY[0]!, now)!.notices,
    },
  ],
});

/** A list that is taken: every mark is said to be kept, and stays only on the screen. */
function marked(body: unknown, now: Date): unknown {
  const { entries = [] } = (body ?? {}) as { entries?: Array<{ enrollmentId: string }> };
  const recordedAt = demoClock(now).toISOString();
  return { results: entries.map(({ enrollmentId }) => ({ enrollmentId, outcome: "applied", recordedAt })) };
}

/** The data that the server would send; undefined where the sample has nothing. `path` goes without `/api/v1/`. */
export function demoAnswer(method: "GET" | "POST", path: string, body?: unknown, now = new Date()): unknown {
  const [route, search = ""] = path.split("?");
  // Written by hand: the phone has no whole URLSearchParams.
  const query = Object.fromEntries(search.split("&").filter(Boolean).map((pair) => pair.split("=").map((part) => decodeURIComponent(part.replace(/\+/g, " "))))) as Record<string, string>;
  if (method === "POST") return route === "owner/attendance/sync" ? marked(body, now) : undefined;
  if (route === "app/session") return session();
  if (route === "app/today") return today(now);
  if (route === "app/week") return week(now, query.date);
  if (route === "app/club") return club(now);
  if (route === "owner/athletes") return demoAthleteList({ q: query.q, groupId: query.groupId }, now);
  if (route === "owner/billing/pending-fees") return demoClubFees(now).pending;
  if (route === "app/family") return family(now, query.athleteId ?? DEMO_FAMILY[0]!);
  if (route === "app/family/fees") return { readAt: demoClock(now).toISOString(), academies: [demoFamilyFeeList(now)], owners: demoFeeOwners(now) } satisfies App.FamilyFees;
  if (route === "app/family/notices") return notices(now);
  if (/^owner\/athletes\/[^/]+\/record$/.test(route!)) {
    for (const answer of demoClubResponders) {
      const found = answer({ pathname: `/api/v1/${route}`, searchParams: new URLSearchParams() }) as { data: unknown } | undefined;
      if (found) return found.data;
    }
  }
  return undefined;
}
