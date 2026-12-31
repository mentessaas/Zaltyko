// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// One router for the whole life of the page, as in Next.
const { refresh, router } = vi.hoisted(() => {
  const refresh = vi.fn();
  return { refresh, router: { refresh } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: "marta" } } } }) } }),
}));
vi.mock("@/components/attendance/TodaySnapshotSaver", () => ({ TodaySnapshotSaver: () => null }));

import { ClubToday, type ClubTodayProps } from "@/components/club/today/ClubToday";
import { defaultMarkDate } from "@/components/club/today/use-roll-calls";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import { getOfflineStore, syncPendingAttendance } from "@/lib/offline-attendance/runtime";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";

const ORG = "org-1";
const look = resolveLeotards([{ id: "g" }]).get("g")!;
const START = Date.now();
const iso = (minutes: number) => new Date(START + minutes * 60_000).toISOString();

function lesson(id: string, from: number, to: number, names: string[], extra: Partial<ClubClass> = {}): ClubClass {
  return {
    id, today: true, cancelled: false, name: id, look, startsAt: iso(from), endsAt: iso(to), timezone: "Europe/Madrid",
    locationId: "site", place: "Pista 1", coachNames: ["Marta"], ...extra,
    gymnasts: names.map((name) => ({ id: `${id}/${name}`, athleteId: name, name, trial: false, mark: null, recordedAt: null })),
  };
}
const base = () => lesson("Base", -20, 40, ["Vera Molina", "Noa Campos", "Alma Vidal"]);
const alevin = () => lesson("Alevín", 60, 120, ["Irene Lara"]);

const props = (classes: ClubClass[], extra: Partial<ClubTodayProps> = {}): ClubTodayProps => ({
  organizationId: ORG, classes, readAt: iso(0), timezone: "Europe/Madrid", pending: null,
  links: { schedule: "/h", requests: "/s", fees: "/c" }, ...extra,
});

type Entry = { enrollmentId: string; status: string; markedAt: string; seenRecordedAt: string | null; opId: string };
let sent: Entry[][];
let answer: (entries: Entry[]) => Response;
const ok = (outcome: (entry: Entry) => string = () => "applied") => (entries: Entry[]) =>
  Response.json({ ok: true, data: { results: entries.map((entry) => ({ enrollmentId: entry.enrollmentId, outcome: outcome(entry), recordedAt: iso(1) })) } });
const online = (value: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);

beforeEach(async () => {
  sent = [];
  answer = ok();
  online(true);
  localStorage.setItem("zaltyko:offline-attendance:user", "marta");
  await getOfflineStore().clearAll();
  publishOwnerPlanUsage(ORG, { readOnly: false, planCode: "club" });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe("/api/v1/owner/attendance/sync");
    const body = JSON.parse(String(init?.body));
    expect(body.organizationId).toBe(ORG);
    sent.push(body.entries);
    return answer(body.entries);
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const user = userEvent.setup();
const tap = (name: string) => user.click(screen.getByRole("button", { name: new RegExp(`^${name}.*: `) }));
const save = () => user.click(screen.getByRole("button", { name: /^Guardar/ }));

describe("the day of a coach", () => {
  const nora = () => lesson("Mini", -30, 50, ["Olga Rey"], { ofOthers: true, coachNames: ["Nora"] });

  it("opens and counts her classes, with the others below", async () => {
    render(<ClubToday {...props([nora(), base(), alevin()])} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Queda 1 clase/);
    expect(screen.getByRole("button", { name: /^Vera/ })).toBeTruthy();
    const others = screen.getByText("1 clase más, de otra persona").closest("details")!;
    expect(others.open).toBe(false);
    await user.click(others.querySelectorAll("button")[0]!);
    // She stands in for Nora: the list is there to take.
    expect(await screen.findByRole("button", { name: /^Olga/ })).toBeTruthy();
  });

  it("says that today is not hers instead of opening the class of another", () => {
    render(<ClubToday {...props([nora()])} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Hoy no tienes clases");
    expect(screen.queryByRole("button", { name: /^Olga/ })).toBeNull();
    expect(screen.getByText("1 clase más, de otra persona").closest("details")!.open).toBe(true);
  });
});

describe("taking the list on Hoy", () => {
  it("saves the whole class in one go, and nothing before", async () => {
    render(<ClubToday {...props([base(), alevin()])} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Queda 1 clase/);
    await tap("Vera");
    expect(sent).toHaveLength(0);
    await save();

    await screen.findByRole("heading", { name: "Lista guardada" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.map(({ enrollmentId, status }) => [enrollmentId, status])).toEqual(
      expect.arrayContaining([["Base/Vera Molina", "absent"], ["Base/Noa Campos", "present"], ["Base/Alma Vidal", "present"]])
    );
    expect(screen.getByText(/Han venido 2 de 3\. Falta Vera\./)).toBeTruthy();
    // An hour away: said, not offered.
    expect(screen.getByText(/Después, Alevín, a las/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pasar Alevín" })).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("dates a gymnast nobody touched the day before, so any mark somebody did make wins over it", async () => {
    const lessonToday = base();
    render(<ClubToday {...props([lessonToday])} />);
    const opened = Date.now();
    await tap("Vera");
    await save();
    await screen.findByRole("heading", { name: "Lista guardada" });
    const at = (name: string) => Date.parse(sent[0]!.find(({ enrollmentId }) => enrollmentId === `Base/${name}`)!.markedAt);
    expect(at("Noa Campos")).toBe(Date.parse(lessonToday.startsAt) - 24 * 3_600_000);
    expect(at("Vera Molina")).toBeGreaterThanOrEqual(opened - 1_000);
  });

  it("never dates a default so old that the phone would throw it away while it waits", () => {
    const now = Date.parse("2027-01-12T18:00:00Z");
    expect(defaultMarkDate({ startsAt: "2027-01-12T17:00:00Z" }, now).toISOString()).toBe("2027-01-11T17:00:00.000Z");
    expect(defaultMarkDate({ startsAt: "2027-01-05T17:00:00Z" }, now).toISOString()).toBe("2027-01-07T18:00:00.000Z");
  });

  it("says so when another person's mark was the last one", async () => {
    answer = ok((entry) => (entry.enrollmentId.endsWith("Noa Campos") ? "superseded" : "applied"));
    render(<ClubToday {...props([base()])} />);
    await save();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(await screen.findByText(/Otra persona cambió esta lista/)).toBeTruthy();
  });

  it("keeps the list on the phone with no signal and sends it by itself later", async () => {
    render(<ClubToday {...props([base()])} />);
    await tap("Vera");
    online(false);
    await save();
    await screen.findByRole("heading", { name: "Lista guardada en este móvil" });
    expect(sent).toHaveLength(0);
    expect(await getOfflineStore().listQueued()).toHaveLength(3);

    online(true);
    await syncPendingAttendance();
    await screen.findByRole("heading", { name: "Lista guardada" });
    expect(sent).toHaveLength(1);
    expect(await getOfflineStore().listQueued()).toHaveLength(0);
  });

  it("tells who asks to sign in again, and loses nothing", async () => {
    answer = () => Response.json({}, { status: 401 });
    render(<ClubToday {...props([base()])} />);
    await save();
    expect(await screen.findByText(/Tu sesión ha caducado/)).toBeTruthy();
    expect(await getOfflineStore().listQueued()).toHaveLength(3);
  });

  it("does not say saved when the server refuses one gymnast, and names her", async () => {
    answer = (entries) =>
      entries.some(({ enrollmentId }) => enrollmentId.endsWith("Alma Vidal")) ? Response.json({ code: "INVALID_RELATION" }, { status: 409 }) : ok()(entries);
    render(<ClubToday {...props([base()])} />);
    await save();
    expect((await screen.findByRole("alert")).textContent).toContain("No se ha podido guardar a Alma Vidal");
    expect(screen.queryByRole("heading", { name: /Lista guardada/ })).toBeNull();
  });

  it("asks once, and reads the page again, when she is no longer in the club", async () => {
    answer = () => Response.json({ type: "https://zaltyko.com/problems/forbidden" }, { status: 403 });
    render(<ClubToday {...props([base()])} />);
    await save();
    expect((await screen.findByRole("alert")).textContent).toContain("No se ha podido guardar");
    // The page is what says that the club is not hers: the server answers it.
    expect(refresh).toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect((await getOfflineStore().listQueued()).map(({ state }) => state)).toEqual(["failed", "failed", "failed"]);
  });

  it("sends only what changed when correcting, and cancelling changes nothing", async () => {
    const done = base();
    done.gymnasts = done.gymnasts.map((gymnast) => ({ ...gymnast, mark: "present", recordedAt: iso(-10) }));
    render(<ClubToday {...props([done], { openId: "Base" })} />);
    await user.click(screen.getByRole("button", { name: "Corregir" }));
    await tap("Noa");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText(/Pleno: 3 de 3/)).toBeTruthy();
    expect(sent).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Corregir" }));
    await tap("Noa");
    await user.click(within(screen.getByRole("group", { name: "Motivo de Noa Campos" })).getByRole("button", { name: "Avisó" }));
    await save();
    expect(await screen.findByText(/Han venido 2 de 3\. Avisó Noa\./)).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toEqual([expect.objectContaining({ enrollmentId: "Base/Noa Campos", status: "excused", seenRecordedAt: iso(-10) })]);
  });

  it("keeps what the coach chose for a gymnast the server refused, also after reloading", async () => {
    answer = (entries) =>
      entries.some(({ enrollmentId }) => enrollmentId.endsWith("Vera Molina")) ? Response.json({}, { status: 403 }) : ok()(entries);
    const first = render(<ClubToday {...props([base()])} />);
    await tap("Vera");
    await save();
    await screen.findByRole("alert");
    first.unmount();

    // The server has the other two and nothing of Vera.
    const reloaded = base();
    reloaded.gymnasts = reloaded.gymnasts.map((gymnast) => (gymnast.name === "Vera Molina" ? gymnast : { ...gymnast, mark: "present", recordedAt: iso(1) }));
    render(<ClubToday {...props([reloaded])} />);
    expect(await screen.findByRole("button", { name: "Vera Molina: falta" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Vera Molina");

    answer = ok();
    await save();
    await screen.findByRole("heading", { name: "Lista guardada" });
    expect(sent.at(-1)).toEqual([expect.objectContaining({ enrollmentId: "Base/Vera Molina", status: "absent" })]);
  });

  it("drops the refused mark once the server already says the same", async () => {
    answer = () => Response.json({}, { status: 403 });
    const first = render(<ClubToday {...props([base()])} />);
    await tap("Vera");
    await save();
    await screen.findByRole("alert");
    first.unmount();
    const done = base();
    done.gymnasts = done.gymnasts.map((gymnast) => ({ ...gymnast, mark: gymnast.name === "Vera Molina" ? "absent" : "present", recordedAt: iso(1) }));
    render(<ClubToday {...props([done], { openId: "Base" })} />);
    await screen.findByText(/No se ha podido guardar/);
    sent = [];
    await user.click(screen.getByRole("button", { name: "Corregir" }));
    await save();
    await waitFor(() => expect(screen.queryByText(/No se ha podido guardar/)).toBeNull());
    expect(sent).toHaveLength(0);
  });

  it("keeps each class apart while two lists are being saved", async () => {
    let release = () => {};
    const slow = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const { entries } = JSON.parse(String(init?.body)) as { entries: Entry[] };
      sent.push(entries);
      await slow;
      return ok()(entries);
    }));
    render(<ClubToday {...props([base(), lesson("Alevín", 10, 70, ["Irene Lara"])])} />);
    await save();
    await user.click(screen.getAllByRole("button", { name: /^Alevín/ })[0]!);
    await save();
    await user.click(screen.getAllByRole("button", { name: /^Base/ })[0]!);
    // Still being saved: no tap can be lost here.
    expect(screen.getByRole("button", { name: /^Vera/ })).toHaveProperty("disabled", true);
    release();
    await screen.findByRole("heading", { name: "Lista guardada" });
    await waitFor(async () => expect(await getOfflineStore().listQueued()).toHaveLength(0));
    expect(screen.getByRole("heading", { level: 2, name: "Base" })).toBeTruthy();
  });

  it("takes the list also in a club over its plan, and leaves the rest for later", async () => {
    publishOwnerPlanUsage(ORG, { readOnly: true, planCode: "club" });
    render(<ClubToday {...props([base()], { tools: { notes: true, levels: true, plan: false } })} />);
    await tap("Vera");
    await save();
    expect(await screen.findByText(/^Han venido 2 de 3\./)).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(screen.queryByText(/Algo que apuntar/)).toBeNull();
  });
});

describe("a class that has not started", () => {
  it("notes only who gave notice and never records that somebody came", async () => {
    render(<ClubToday {...props([lesson("Alevín", 120, 180, ["Irene Lara", "Sara León"])])} />);
    expect(screen.getByText(/^Empieza a las .* Toca a quien haya avisado$/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar avisos" })).toHaveProperty("disabled", true);
    await tap("Irene");
    expect(screen.getByRole("button", { name: "Irene Lara: avisó" })).toBeTruthy();
    await save();
    expect(await screen.findByText(/^Apuntado\./)).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toEqual([expect.objectContaining({ enrollmentId: "Alevín/Irene Lara", status: "excused" })]);
    expect(screen.queryByRole("heading", { name: /Lista guardada/ })).toBeNull();
  });

  it("can send again the notice the server refused, also after reloading and without tapping anybody", async () => {
    const later = () => lesson("Alevín", 120, 180, ["Irene Lara", "Sara León"]);
    answer = () => Response.json({ type: "https://zaltyko.com/problems/forbidden" }, { status: 403 });
    const first = render(<ClubToday {...props([later()])} />);
    await tap("Irene");
    await save();
    await screen.findByRole("alert");
    first.unmount();

    // Her access was given back.
    answer = ok();
    sent = [];
    render(<ClubToday {...props([later()])} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Vuelve a intentarlo");
    expect(screen.getByRole("button", { name: "Guardar avisos" })).toHaveProperty("disabled", false);
    await save();
    expect(await screen.findByText(/^Apuntado\./)).toBeTruthy();
    expect(sent).toEqual([[expect.objectContaining({ enrollmentId: "Alevín/Irene Lara", status: "excused" })]]);
    expect(await getOfflineStore().listQueued()).toHaveLength(0);
  });
});

describe("after saving", () => {
  it("leads a coach to the list she missed today", async () => {
    render(<ClubToday {...props([lesson("Mini", -120, -60, ["Leire Bravo"]), base()])} />);
    await save();
    await screen.findByRole("heading", { name: "Lista guardada" });
    expect(screen.getByText("Falta la lista de Mini.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Pasar Mini" }));
    await save();
    expect(await screen.findByText("No queda ninguna lista por pasar.")).toBeTruthy();
  });

  it("says a refused save in the bar that never leaves the screen, next to the button", async () => {
    answer = () => Response.json({}, { status: 403 });
    render(<ClubToday {...props([base()])} />);
    await tap("Vera");
    await save();
    const bar = screen.getByRole("button", { name: "Guardar lista" }).closest(".sticky")!;
    expect(bar.contains(await screen.findByRole("alert"))).toBe(true);
    expect(bar.contains(screen.getByRole("group", { name: "Motivo de Vera Molina" }))).toBe(true);
  });
});

describe("what waits", () => {
  it("says who wants to try, in the words of who asked", () => {
    const pending = { requests: 3, request: { name: "Julia", birthYear: 2018, askedBy: "Carmen Ortiz" }, missingLists: 0, missingListId: null, owed: null };
    render(<ClubToday {...props([base()], { pending })} />);
    expect(screen.getByText("Julia, de 2018, quiere probar")).toBeTruthy();
    expect(screen.getByText("Lo pide Carmen Ortiz. Y 2 más")).toBeTruthy();
  });

  it("says what waits for the club of a family that booked by itself", () => {
    const pending = { requests: 1, request: { name: "Nil", birthYear: 2019, askedBy: "Olga", line: "Nil quiere la plaza en Base." }, missingLists: 0, missingListId: null, owed: null };
    render(<ClubToday {...props([base()], { pending })} />);
    expect(screen.getByText("Nil quiere la plaza en Base.")).toBeTruthy();
    expect(screen.queryByText(/quiere probar/)).toBeNull();
  });

  it("opens the missing list of another day without leaving the screen", async () => {
    const yesterday = lesson("Mini", -24 * 60, -23 * 60, ["Leire Bravo"], { today: false });
    const pending = { requests: 0, request: null, missingLists: 3, missingListId: "Mini", owed: [{ currency: "EUR", families: 2, cents: 9_050 }] };
    render(<ClubToday {...props([yesterday, base()], { pending })} />);
    expect(screen.getByText(/Después, otras 2 de esta semana/)).toBeTruthy();
    expect(screen.getByText("2 familias deben la cuota")).toBeTruthy();
    expect(screen.getByText(/Suman 90,50\s€/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Pasarla" }));
    expect(screen.getByRole("heading", { level: 2, name: "Mini" })).toBeTruthy();
    expect(screen.getByText("Ayer")).toBeTruthy();
    // Its id goes to the address before saving, so that the next read brings it again.
    await save();
    await screen.findByRole("heading", { name: "Lista guardada" });
    expect(new URL(window.location.href).searchParams.get("sessionId")).toBe("Mini");
    await user.click(screen.getAllByRole("button", { name: /^Base/ })[0]!);
    expect(new URL(window.location.href).searchParams.has("sessionId")).toBe(false);
  });

  it("says when the class in the address no longer exists", () => {
    render(<ClubToday {...props([base()], { openId: "otra" })} />);
    expect(screen.getByText("Esa clase ya no está disponible.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Base" })).toBeTruthy();
  });

  it("points to the timetable on a day with no classes", () => {
    render(<ClubToday {...props([])} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Hoy no hay clases");
    expect(screen.getByRole("link", { name: "Ver el horario" }).getAttribute("href")).toBe("/h");
  });
});
