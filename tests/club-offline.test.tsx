// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// One router for the whole life of the page, as in Next.
const router = vi.hoisted(() => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/pasar-lista-sin-conexion" }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: "marta" } } } }) } }),
}));

import { OfflineClub } from "@/components/club/today/OfflineClub";
import { resolveLeotards } from "@/lib/club-ui/design";
import { checkKeptLists, getOfflineStore } from "@/lib/offline-attendance/runtime";
import type { SnapshotSession, TodaySnapshot } from "@/lib/offline-attendance/types";

const user = userEvent.setup();
const now = Date.now();
const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
const day = (back = 0) => new Intl.DateTimeFormat("en-CA").format(new Date(now - back * 86_400_000));
const base: SnapshotSession = {
  id: "ses", classId: "class", className: "Clase de los lunes", startTime: "17:00", endTime: "18:00", marks: {},
  athletes: ["Vera Molina", "Noa Campos", "Alma Vidal"].map((name) => ({ id: `enr-${name}`, name, groupName: null })),
  club: { name: "Base 3", look: resolveLeotards([{ id: "g" }]).get("g")!, startsAt: at(-10), endsAt: at(50), timezone: "Europe/Madrid", place: "Pista 1" },
};
const keep = (extra: Partial<TodaySnapshot> = {}) =>
  getOfflineStore().putSnapshot({ key: `marta:${extra.academyId ?? "org"}`, source: "owner", userId: "marta", academyId: "org", academyName: "Marea", date: day(), savedAt: at(-60), sessions: [base], ...extra });

beforeEach(() => {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
  // No signal: whatever is asked fails.
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  const store = getOfflineStore();
  for (const { key } of await store.listSnapshots()) await store.deleteSnapshot(key);
  for (const { key } of await store.listQueued()) await store.deleteQueued(key);
});

describe("Hoy with no signal", () => {
  it("takes the list over what the phone kept, with its leotard, and keeps it to send later", async () => {
    await keep();
    render(<OfflineClub />);
    expect(await screen.findByRole("heading", { name: "Base 3" })).toBeTruthy();
    expect(screen.getByText(/^Puedes pasar lista: se envía sola/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /^Vera/ }));
    await user.click(screen.getByRole("button", { name: "Guardar lista" }));
    expect(await screen.findByRole("heading", { name: "Lista guardada en este móvil" })).toBeTruthy();
    const queued = await getOfflineStore().listQueued();
    expect(queued.map(({ athleteId, status, academyId, state }) => [athleteId, status, academyId, state]).sort()).toEqual([
      ["enr-Alma Vidal", "present", "org", "pending"], ["enr-Noa Campos", "present", "org", "pending"], ["enr-Vera Molina", "absent", "org", "pending"],
    ]);
  });

  it("still tells the classes of a coach from those of the others", async () => {
    await keep({ sessions: [{ ...base, club: { ...base.club!, ofOthers: true } }] });
    render(<OfflineClub />);
    expect(await screen.findByRole("heading", { name: "Hoy no tienes clases" })).toBeTruthy();
    expect(screen.getByText("1 clase más, de otra persona")).toBeTruthy();
  });

  it("opens a list kept before the redesign, without its leotard", async () => {
    await keep({ sessions: [{ ...base, club: undefined, startTime: null }] });
    render(<OfflineClub />);
    expect(await screen.findByRole("heading", { name: "Clase de los lunes" })).toBeTruthy();
  });

  it("does not pass off the list of yesterday, or of somebody else, as the one of today", async () => {
    await keep({ date: day(1) });
    await keep({ key: "ana:org", userId: "ana" });
    render(<OfflineClub />);
    expect(await screen.findByRole("heading", { name: "No hay lista de hoy en este móvil" })).toBeTruthy();
    expect(screen.queryByText("Vera")).toBeNull();
  });

  it("says when there is signal again, and the way back", async () => {
    await keep();
    render(<OfflineClub />);
    await screen.findByRole("heading", { name: "Base 3" });
    await user.click(screen.getByRole("button", { name: "Guardar lista" }));
    await screen.findByRole("heading", { name: "Lista guardada en este móvil" });
    // The signal is back and the server takes it.
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const { entries } = JSON.parse(String(init?.body ?? "{}")) as { entries: Array<{ opId: string; sessionId: string; enrollmentId: string; status: string }> };
      return Response.json({ ok: true, data: { results: (entries ?? []).map((entry) => ({ ...entry, outcome: "applied", recordedAt: at(0) })) } });
    }));
    window.dispatchEvent(new Event("online"));
    expect(await screen.findByText(/No queda ninguna lista por enviar\./)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: "Volver a Zaltyko" }).getAttribute("href")).toBe("/owner/attendance?organizationId=org"));
  });

  it("takes the list off the screen when the club is no longer hers", async () => {
    await keep();
    render(<OfflineClub />);
    await screen.findByRole("heading", { name: "Base 3" });
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    vi.stubGlobal("fetch", vi.fn(async () =>
      Response.json({ type: "https://zaltyko.com/problems/not-found" }, { status: 404 })));
    await checkKeptLists();
    expect(await screen.findByRole("heading", { name: "No hay lista de hoy en este móvil" })).toBeTruthy();
    expect(screen.queryByText("Vera")).toBeNull();
  });
});
