import { describe, expect, it } from "vitest";

import { ownerWorkspaceCapabilitiesFor } from "@/components/owner-dashboard/owner-workspace-capabilities";
import {
  classDay,
  classState,
  classStatus,
  dayLanes,
  dayTitle,
  firstToOpen,
  isFarAhead,
  longDate,
  nextAfter,
} from "@/components/club/today/day";
import { resolveLeotards } from "@/lib/club-ui/design";
import { clubSections } from "@/lib/club-ui/sections";
import type { AttendanceMark, ClubClass } from "@/modules/owner-dashboard/application/club-day";

const look = resolveLeotards([{ id: "g" }]).get("g")!;
/** Winter time in Madrid is UTC+1. */
const at = (time: string, day = "2027-01-12") => `${day}T${time}:00+01:00`;
const now = new Date(at("17:24"));

function lesson(id: string, from: string, to: string, extra: Partial<ClubClass> & { marks?: Array<AttendanceMark | null> } = {}): ClubClass {
  const { marks = [null, null], ...rest } = extra;
  return {
    id, today: true, cancelled: false, name: id, look, startsAt: at(from), endsAt: at(to), timezone: "Europe/Madrid",
    locationId: "l", place: "Pista 1", coachNames: [], ...rest,
    gymnasts: marks.map((mark, i) => ({ id: `${id}-${i}`, name: `Niña ${i}`, trial: false, mark, recordedAt: null })),
  };
}

describe("what the day says", () => {
  const mini = lesson("Mini", "16:00", "17:00", { marks: ["present", "absent", "late"] });
  const base = lesson("Base", "17:00", "18:30");
  const alevin = lesson("Alevín", "18:00", "19:30");
  const late = lesson("Chicos", "16:00", "17:15");

  it("puts every class in one state", () => {
    expect(classState(mini, now)).toBe("saved");
    expect(classState(base, now)).toBe("now");
    expect(classState(alevin, now)).toBe("next");
    expect(classState(late, now)).toBe("late");
    expect(classState({ ...base, cancelled: true }, now)).toBe("cancelled");
  });

  it("says it in the words of the gym, without inventing", () => {
    expect(classStatus(mini, now)).toBe("2 de 3 han venido");
    expect(classStatus(base, now)).toBe("2 gimnastas, ahora");
    expect(classStatus(alevin, now)).toBe("En 36 min");
    expect(classStatus(late, now)).toBe("Lista sin pasar");
    expect(classStatus(lesson("x", "16:00", "17:00", { marks: ["present", null] }), now)).toBe("Lista a medias");
    // Marked hours before: nobody "has come" yet.
    expect(classStatus(lesson("x", "20:00", "21:00", { marks: ["present", "present"] }), now)).toBe("Lista adelantada");
    expect(isFarAhead(lesson("x", "17:39", "19:00"), now)).toBe(false);
    expect(isFarAhead(lesson("x", "17:40", "19:00"), now)).toBe(true);
    // Nobody in the class: there is no list to miss.
    expect(classStatus(lesson("x", "16:00", "17:00", { marks: [] }), now)).toBe("Sin gimnastas");
  });

  it("answers with the title what is left", () => {
    expect(dayTitle([mini, base, alevin], now)).toBe("Queda 1 clase esta tarde");
    expect(dayTitle([base, alevin, lesson("Z", "20:00", "21:00")], now)).toBe("Quedan 2 clases esta tarde");
    expect(dayTitle([lesson("M", "10:00", "11:00")], new Date(at("09:00")))).toBe("Queda 1 clase hoy");
    expect(dayTitle([mini, base], now)).toBe("Base está en el tapiz");
    expect(dayTitle([mini, late], now)).toBe("Falta la lista de Chicos");
    expect(dayTitle([mini], now)).toBe("No quedan clases hoy");
    expect(dayTitle([], now)).toBe("Hoy no hay clases");
  });

  it("opens the class on the floor, then the first list to do", () => {
    expect(firstToOpen([late, base, alevin], now)?.id).toBe("Base");
    expect(firstToOpen([mini, late, alevin], now)?.id).toBe("Chicos");
    expect(firstToOpen([mini], now)?.id).toBe("Mini");
    // The class on the floor has its list and the next one is far away: a coach comes back to hers to write something down.
    const done = { ...base, gymnasts: base.gymnasts.map((gymnast) => ({ ...gymnast, mark: "present" as const })) };
    expect(firstToOpen([done, { ...alevin, startsAt: new Date(now.getTime() + 90 * 60_000).toISOString() }], now)?.id).toBe("Base");
    expect(firstToOpen([done, { ...alevin, startsAt: new Date(now.getTime() + 5 * 60_000).toISOString() }], now)?.id).toBe(alevin.id);
    expect(firstToOpen([], now)).toBeUndefined();
  });

  it("leads to the class on the floor, then to a list nobody took, then to the next class", () => {
    expect(nextAfter([late, base, alevin], alevin, now)?.id).toBe("Base");
    expect(nextAfter([mini, late, base, alevin], base, now)?.id).toBe("Chicos");
    expect(nextAfter([mini, base, alevin], base, now)?.id).toBe("Alevín");
    expect(nextAfter([base, { ...alevin, cancelled: true }], base, now)).toBeUndefined();
  });

  it("names the day of a class of another day", () => {
    const other = (day: string) => classDay({ ...base, startsAt: at("17:00", day) }, now);
    expect(other("2027-01-12")).toBe("Hoy");
    expect(other("2027-01-11")).toBe("Ayer");
    expect(other("2027-01-08")).toBe("Viernes 8 de enero");
    expect(longDate(now, "Europe/Madrid")).toBe("Martes 12 de enero");
  });

  it("gives each place a lane and stacks what happens at once", () => {
    const board = dayLanes([
      lesson("a", "17:00", "18:30", { place: "Pista 10" }),
      lesson("b", "17:00", "18:00", { place: "Pista 2" }),
      lesson("c", "17:30", "18:30", { place: "Pista 2" }),
      lesson("d", "18:00", "19:00", { place: "Pista 2" }),
    ]);
    expect(board.lanes.map(({ place, rows }) => [place, rows])).toEqual([["Pista 2", 2], ["Pista 10", 1]]);
    expect(board.lanes[0]!.items.map(({ item, row }) => [item.id, row])).toEqual([["b", 0], ["c", 1], ["d", 0]]);
    expect([board.from / 60, board.to / 60]).toEqual([17, 21]);
  });

  it("does not end before it starts when a class crosses midnight", () => {
    const { lanes } = dayLanes([{ ...lesson("noche", "23:00", "23:30"), endsAt: at("00:30", "2027-01-13") }]);
    expect(lanes[0]!.items[0]).toMatchObject({ from: 23 * 60, to: 24.5 * 60 });
  });
});

describe("the five sections", () => {
  const sections = (role: string, pathname = "/owner", scope = "all") =>
    clubSections({
      capabilities: ownerWorkspaceCapabilitiesFor({ role, locationScopeMode: scope }),
      organizationId: "org", locationId: "site", pathname,
    });

  it("shows the owner all five, without the old screens that repeat them", () => {
    const all = sections("owner");
    expect(all.map(({ label }) => label)).toEqual(["Hoy", "Gimnastas", "Horario", "Cobros", "Club"]);
    expect(all.flatMap(({ links }) => links.map(({ label }) => label))).toEqual([
      "Hoy", "Gimnastas", "Solicitudes", "Documentos", "Semana", "Cobros", "Cuotas del mes", "Club",
    ]);
  });

  it("never offers money or the club to a coach", () => {
    const coach = sections("coach", "/owner/attendance");
    expect(coach.map(({ label }) => label)).toEqual(["Hoy", "Gimnastas", "Horario"]);
    expect(coach[0]).toMatchObject({ active: true, href: "/owner/attendance?organizationId=org&locationId=site" });
    // What the federation publishes is for everybody; nothing else of the section is hers.
    expect(coach.flatMap(({ links }) => links.map(({ label }) => label))).toEqual(["Hoy", "Gimnastas", "Documentos", "Semana"]);
  });

  it("follows what a manager of one site may open", () => {
    const manager = sections("manager", "/owner/groups", "selected");
    expect(manager.map(({ label }) => label)).toEqual(["Hoy", "Gimnastas", "Horario", "Club"]);
    expect(manager[1]).toMatchObject({ active: true, href: "/owner/athletes?organizationId=org&locationId=site" });
    expect(manager[1]!.links.map(({ label }) => label)).toEqual(["Gimnastas", "Solicitudes", "Documentos"]);
  });

  it("marks one section for every screen, old ones included", () => {
    for (const [path, label] of [
      ["/owner", "Hoy"], ["/owner/attendance", "Hoy"], ["/owner/athletes/import", "Gimnastas"], ["/owner/skills/evaluate", "Gimnastas"],
      ["/owner/classes", "Horario"], ["/owner/groups", "Gimnastas"], ["/owner/enrollments", "Gimnastas"], ["/owner/monthly-invoices", "Cobros"], ["/owner/subscription", "Club"], ["/owner/staff", "Club"], ["/owner/settings", "Club"],
    ] as const) {
      expect(sections("owner", path).filter(({ active }) => active).map((section) => section.label), path).toEqual([label]);
    }
  });

  it("shows the assistant inside Club when it is offered, and never to a coach", () => {
    const labels = (role: string, assistant: boolean) =>
      clubSections({ capabilities: ownerWorkspaceCapabilitiesFor({ role, locationScopeMode: "all" }), organizationId: "org", locationId: "site", pathname: "/owner/ayudante", assistant })
        .find(({ label }) => label === "Club")?.links.map(({ label, active }) => [label, active]);
    expect(labels("owner", true)).toEqual([["Club", false], ["Ayudante", true]]);
    expect(labels("manager", true)).toEqual([["Club", false], ["Ayudante", true]]);
    expect(labels("owner", false)).toEqual([["Club", false]]);
    expect(labels("coach", true)).toBeUndefined();
  });

  it("shows «Tu semana» inside Hoy when it is on, only to who runs the whole club", () => {
    const links = (role: string, locationScopeMode: string, week: boolean) =>
      clubSections({ capabilities: ownerWorkspaceCapabilitiesFor({ role, locationScopeMode }), organizationId: "org", locationId: "site", pathname: "/owner/semana", week })
        .find(({ label }) => label === "Hoy")!.links.map(({ label, href, active }) => [label, href, active]);
    expect(links("owner", "all", true)).toEqual([["Hoy", "/owner?organizationId=org&locationId=site", false], ["Tu semana", "/owner/semana?organizationId=org", true]]);
    for (const [role, mode, on] of [["owner", "all", false], ["manager", "all", true], ["admin", "selected", true], ["coach", "all", true]] as const) expect(links(role, mode, on)).toHaveLength(1);
  });

  it("shows the events inside Horario when they are on, never to a coach, and its pages belong there anyway", () => {
    const horario = (role: string, events: boolean) =>
      clubSections({ capabilities: ownerWorkspaceCapabilitiesFor({ role, locationScopeMode: "all" }), organizationId: "org", locationId: "site", pathname: "/owner/eventos/x", events })
        .find(({ label }) => label === "Horario")!;
    expect(horario("owner", true).links.at(-1)).toEqual({ label: "Eventos", href: "/owner/eventos?organizationId=org", active: true });
    expect(horario("manager", true).links.map(({ label }) => label)).toContain("Eventos");
    for (const [role, on] of [["owner", false], ["coach", true]] as const) expect(horario(role, on).links.map(({ label }) => label)).not.toContain("Eventos");
    expect(horario("owner", false).active).toBe(true);
  });

  it("offers nothing without a checked academy and role", () => {
    expect(clubSections({ capabilities: undefined, organizationId: "org", locationId: null, pathname: "/owner" })).toEqual([]);
    expect(
      clubSections({ capabilities: ownerWorkspaceCapabilitiesFor({ role: "owner", locationScopeMode: "all" }), organizationId: null, locationId: null, pathname: "/owner" })
    ).toEqual([]);
  });
});
