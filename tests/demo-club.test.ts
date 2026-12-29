import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEMO_FAMILY,
  DEMO_PRACTICE,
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
} from "@/modules/demo/demo-club";
import { addDays } from "@/modules/demo/demo-fixtures";
import { createDemoFetch } from "@/modules/demo/demo-guard";
import { clubDemoHrefFor, clubHrefAt, clubRealPath } from "@/modules/demo/demo-routes";

afterEach(() => void vi.useRealTimers());

/** Any hour of a week, the change of year and both changes of clock. */
const MOMENTS = [
  ...Array.from({ length: 7 }, (_, day) => `2026-12-${14 + day}T09:00:00Z`),
  "2026-12-31T23:30:00Z",
  "2027-01-01T02:00:00Z",
  "2027-03-28T01:30:00Z",
  "2027-10-31T00:30:00Z",
].map((text) => new Date(text));

describe("the club of the demo", () => {
  it.each(MOMENTS)("has a class on the floor with its list to take, whoever comes and whenever (%s)", (now) => {
    const clock = demoClock(now);
    const classes = demoClubDay(now).filter(({ today }) => today);
    const live = classes.filter(({ startsAt, endsAt }) => new Date(startsAt) <= clock && new Date(endsAt) > clock);
    expect(live).toHaveLength(1);
    expect(live[0]!.gymnasts.length).toBeGreaterThan(8);
    expect(live[0]!.gymnasts.every(({ mark }) => mark === null)).toBe(true);
    expect(classes.length).toBeGreaterThanOrEqual(3);
    expect(clock.toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" })).toBe("17:20");
    // The list that is missing is of the last day with classes, and can be opened.
    const missing = demoClubDay(now).find(({ id }) => id === demoClubPending(now).missingListId)!;
    expect(missing.today).toBe(false);
    expect(new Date(missing.endsAt) < clock).toBe(true);
  });

  it("tells the same story on every screen", () => {
    const now = MOMENTS[0]!;
    const list = demoAthleteList({}, now);
    const { pending, paid, month } = demoClubFees(now);
    expect(new Set(list.items.map(({ name }) => name)).size).toBe(list.total);
    expect(list.groups.reduce((sum, { memberCount }) => sum + memberCount, 0)).toBe(list.total);
    expect(list.groups.every(({ look }) => look)).toBe(true);
    // Everybody has paid or still owes, and the money adds up.
    const owing = pending.items.flatMap(({ charges }) => charges);
    expect(paid.total + owing.length).toBe(list.total);
    const [{ billedCents, collectedCents }] = month.totals as [{ billedCents: number; collectedCents: number }];
    expect(collectedCents + pending.totals[0]!.outstandingCents).toBe(billedCents);
    expect(list.items.filter(({ overdue }) => overdue).length).toBe(owing.filter(({ overdue }) => overdue).length);
    // What the two sisters owe is what their family sees.
    const family = pending.items.find(({ athleteNames }) => athleteNames.length === 2)!;
    const seen = demoFamilyFeeList(now).fees.reduce((sum, { pendingCents }) => sum + pendingCents, 0);
    expect(seen).toBe(family.outstandingCents);
    expect(demoClubWeek(addDays(demoDay(now), 1 - new Date(`${demoDay(now)}T12:00Z`).getUTCDay()), now)).toHaveLength(20);
  });

  it("shows a family only its own gymnasts", () => {
    expect(DEMO_FAMILY.map((id) => demoFamilyHome(id)?.kids.length)).toEqual([2, 2]);
    expect(demoFamilyHome(demoAthleteList().items.find(({ athleteId }) => !DEMO_FAMILY.includes(athleteId))!.athleteId)).toBeNull();
  });

  it("answers in the browser what its screens ask, and lets a level be tried without sending it", async () => {
    const baseFetch = vi.fn();
    const blocked = vi.fn();
    const ask = createDemoFetch({
      origin: "https://zaltyko.test",
      baseFetch: baseFetch as unknown as typeof fetch,
      responders: demoClubResponders,
      practice: DEMO_PRACTICE,
      onWriteBlocked: blocked,
    });
    const [first] = demoAthleteList().items;
    const data = async (url: string) => (await (await ask(url)).json()).data;
    expect((await data(`/api/v1/owner/athletes?q=${encodeURIComponent("lucia")}`)).items[0].name).toMatch(/^Lucía/);
    expect((await data(`/api/v1/owner/athletes/${first!.athleteId}/record`)).athlete.name).toBe(first!.name);
    expect((await data(`/api/v1/owner/athletes/${first!.athleteId}/skills`)).templates[0].levels.length).toBeGreaterThan(1);
    expect((await data(`/api/v1/owner/search?q=base`)).items.map(({ title }: { title: string }) => title)).toEqual(["Base 3", "Base 5"]);
    expect((await ask("/api/v1/owner/skill-evaluations", { method: "POST", body: "{}" })).status).toBe(200);
    expect(blocked).not.toHaveBeenCalled();
    for (const url of ["/api/v1/owner/billing/manual-payments", "/api/v1/owner/athletes", "/api/v1/owner/sessions/x/observations"]) {
      expect((await ask(url, { method: "POST", body: "{}" })).status).toBe(403);
    }
    expect((await ask(`/api/v1/owner/athletes/nobody/record`)).status).toBe(404);
    expect(baseFetch).not.toHaveBeenCalled();
  });
});

describe("where the links of the new screens go in the demo", () => {
  it.each([
    ["/owner?organizationId=a&sessionId=b", "/demo?organizationId=a&sessionId=b"],
    ["/owner/attendance?sessionId=b", "/demo?sessionId=b"],
    ["/owner/calendar?fecha=2026-12-21", "/demo/clases?fecha=2026-12-21"],
    ["/owner/athletes?athleteId=x", "/demo/gimnastas?athleteId=x"],
    ["/owner/payments?groupId=x#familia-1", "/demo/cuotas?groupId=x#familia-1"],
    ["/familia/gimnastas/x", "/demo/familia/gimnastas/x"],
    ["/owner/club", "/demo/mas"],
    ["/owner/monthly-invoices", "/demo/mas"],
    ["/familia/gimnastas/x/diplomas/y", "/demo/diploma"],
    ["/owner/semana", "/demo/semana"],
    ["/owner/attendance/temporada?groupId=g", "/demo/temporada?groupId=g"],
    ["/owner/attendance/plan?sessionId=s", "/demo/clase?sessionId=s"],
    ["/owner/skills/biblioteca", "/demo/biblioteca"],
  ])("%s goes to %s", (real, demo) => {
    expect(clubDemoHrefFor(real)).toBe(demo);
  });

  it("leaves the rest alone, and knows which section each page is", () => {
    for (const href of ["/pricing", "/auth/register?role=owner", "https://example.com/owner", "mailto:a@b.c"]) expect(clubDemoHrefFor(href)).toBeNull();
    expect(clubRealPath("/demo/clases")).toBe("/owner/calendar");
    expect(clubRealPath("/demo")).toBe("/owner");
    expect(clubRealPath("/owner/payments")).toBe("/owner/payments");
    expect(clubHrefAt("/demo/cuotas", "/owner/payments?ver=pagadas")).toBe("/demo/cuotas?ver=pagadas");
    expect(clubHrefAt("/owner/payments", "/owner/payments?ver=pagadas")).toBe("/owner/payments?ver=pagadas");
  });
});
