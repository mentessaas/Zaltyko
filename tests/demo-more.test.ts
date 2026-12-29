import { describe, expect, it } from "vitest";

import { demoClubDay, GROUPS, groupId } from "@/modules/demo/demo-club";
import { DEMO_DISCIPLINES, demoLibraryResponders } from "@/modules/demo/demo-library";
import { demoAnswers, demoBusinessWeek, demoClassPlan, demoDiploma, demoSeason } from "@/modules/demo/demo-more";
import { competes } from "@/modules/group-season/domain/answers";
import { buildMacroSeason } from "@/modules/group-season/domain/macro/answers";
import { buildSeason } from "@/modules/group-season/domain/season";

/** The demo is opened any day of the year, and its dates move with it. */
const DAYS = ["2026-09-08", "2026-12-29", "2027-01-31", "2027-03-25", "2027-06-29", "2027-07-31", "2027-08-02", "2028-02-29"].map((day) => new Date(`${day}T10:00:00Z`));

describe("what the demo shows besides the afternoon", () => {
  it.each(DAYS)("the season and the class of every group can be made on %s", (now) => {
    for (const group of GROUPS) {
      const { saved, today } = demoSeason(groupId(group.n), now);
      const answers = demoAnswers(group, today);
      expect(saved.answers).toEqual(answers);
      const weeks = competes(answers) ? buildMacroSeason(answers).weeks : buildSeason(answers).weeks;
      if (competes(answers)) expect(buildMacroSeason(answers).plan.tracks.filter(({ late }) => late).length, group.name).toBeLessThan(5);
      expect(weeks.length, group.name).toBeGreaterThan(25);
      expect(demoClassPlan({ group: groupId(group.n) }, now).lesson.group.n).toBe(group.n);
    }
  });

  it.each(DAYS)("there is something to do this week on %s", (now) => {
    const week = demoBusinessWeek(now);
    expect(week.started).toBe(true);
    expect(week.tasks.length).toBeGreaterThan(0);
    // Nobody real: no telephone and no mail.
    expect(JSON.stringify(week)).not.toMatch(/"(?:phone|email)":"/);
  });

  it("opens the plan of the class that is on the floor", () => {
    const now = DAYS[1]!;
    for (const { id, name } of demoClubDay(now)) expect(demoClassPlan({ sessionId: id }, now).item.name).toBe(name);
  });

  it("has something for the day in the season", () => {
    expect(demoClassPlan({ group: groupId(4) }, DAYS[1]!).season.day).not.toBeNull();
    expect(demoClassPlan({ group: groupId(2) }, DAYS[1]!).builder.season?.goals.length).toBeGreaterThan(0);
  });

  it("answers the library in the browser, and says where each element is from", () => {
    const ask = (path: string, query: Record<string, string> = {}) =>
      demoLibraryResponders.map((one) => one({ pathname: `/api/v1/owner/element-library${path}`, searchParams: new URLSearchParams(query) })).find(Boolean) as { data: never } | undefined;
    for (const discipline of DEMO_DISCIPLINES) {
      const { elements } = ask("", { discipline, apparatus: discipline === "rhythmic" ? "body" : "beam" })!.data as { elements: Array<{ id: string }> };
      expect(elements.length).toBeGreaterThan(5);
      expect((ask(`/${elements[0]!.id}`)!.data as { attribution: string }).attribution).toContain("documento oficial");
    }
    expect(ask("/nobody")).toBeUndefined();
  });

  it("has a diploma with what she got", () => {
    expect(demoDiploma(DAYS[1]).achievements.length).toBeGreaterThan(2);
  });
});
