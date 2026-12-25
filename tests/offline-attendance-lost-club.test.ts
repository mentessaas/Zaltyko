import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER = "11111111-1111-4111-8111-111111111111";
const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: session.userId ? { user: { id: session.userId } } : null } }) },
  }),
}));

import { listFailed, recordMark } from "@/lib/offline-attendance/queue";
import {
  checkKeptLists,
  getOfflineStore,
  refreshTodaySnapshot,
  syncPendingAttendance,
} from "@/lib/offline-attendance/runtime";
import { saveSnapshot } from "@/lib/offline-attendance/snapshot";

const COLLEAGUE = "99999999-9999-4999-8999-999999999999";
const LOST = "22222222-2222-4222-8222-222222222221";
const STAYS = "22222222-2222-4222-8222-222222222222";
const SAVED = new Date(Date.now() - 3_600_000).toISOString();

const problem = (status: number, type: string) => () =>
  Response.json({ type: `https://zaltyko.com/problems/${type}`, status }, { status });
const payload = (academyId: string, userId = USER) => ({
  source: "owner" as const, academyId, userId, date: "2026-12-24", generatedAt: SAVED,
  sessions: [{
    id: "s1", classId: "c1", className: "Base 3", startTime: "17:00", endTime: "18:00", marks: {},
    athletes: [{ id: "e1", name: "Gimnasta sintética", groupName: null }],
  }],
});
const today = (academyId: string) => () =>
  Response.json({ ok: true, data: { ...payload(academyId), generatedAt: new Date().toISOString() } });

/** What the server answers for each club. */
let answers: Record<string, () => Response | Promise<Response>>;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const asked = new URL(url, "https://club.test").searchParams.get("organizationId")
    ?? JSON.parse(String(init?.body)).organizationId;
  return answers[asked]();
});
const lists = async () => (await getOfflineStore().listSnapshots()).map(({ key }) => key).sort();
const ALL = [`${USER}:${LOST}`, `${USER}:${STAYS}`, `${COLLEAGUE}:${LOST}`].sort();
const WITHOUT_LOST = [`${USER}:${STAYS}`, `${COLLEAGUE}:${LOST}`].sort();

beforeEach(async () => {
  session.userId = USER;
  answers = { [LOST]: problem(404, "not-found"), [STAYS]: today(STAYS) };
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  const store = getOfflineStore();
  await store.clearAll();
  // She has two clubs, and a colleague of the first one uses the same tablet.
  await saveSnapshot(store, payload(LOST));
  await saveSnapshot(store, payload(STAYS));
  await saveSnapshot(store, payload(LOST, COLLEAGUE));
  expect(await lists()).toEqual(ALL);
});
afterEach(() => vi.unstubAllGlobals());

describe("the list of a club she is no longer in", () => {
  it.each([
    ["404, the club is not hers", problem(404, "not-found")],
    ["403, no site of it is hers", problem(403, "location-scope-denied")],
  ])("goes away with a %s, and only that one", async (_, answer) => {
    answers[LOST] = answer;
    expect(await refreshTodaySnapshot(LOST, "owner")).toBeNull();
    expect(await lists()).toEqual(WITHOUT_LOST);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ["no signal", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a 500", problem(500, "not-found")],
    ["a 503", () => new Response("", { status: 503 })],
    ["a 401", problem(401, "authentication-required")],
    ["a 429", () => Response.json({ error: "RATE_LIMIT_EXCEEDED" }, { status: 429 })],
    ["a 404 that is not of Zaltyko", () => new Response("<html>Not found</html>", { status: 404 })],
    ["a 403 that is not of Zaltyko", () => Response.json({ error: "Forbidden" }, { status: 403 })],
    ["the welcome page of a wifi", () => new Response("<html>Hola</html>", { status: 200 })],
  ])("stays with %s", async (_, answer) => {
    answers[LOST] = answer;
    await refreshTodaySnapshot(LOST, "owner");
    await checkKeptLists();
    expect(await lists()).toEqual(ALL);
  });

  it("is asked about from any page, and asking does not renew the others", async () => {
    await checkKeptLists();
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(
      [LOST, STAYS].map((id) => `/api/v1/owner/attendance/today?organizationId=${id}`)
    );
    expect(await lists()).toEqual(WITHOUT_LOST);
    expect((await getOfflineStore().getSnapshot(`${USER}:${STAYS}`))?.savedAt).toBe(SAVED);
  });

  it("is not written back by an answer that was on its way", async () => {
    let arrive: (answer: Response) => void = () => undefined;
    answers[LOST] = () => new Promise((resolve) => (arrive = resolve));
    const slow = refreshTodaySnapshot(LOST, "owner");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    answers[LOST] = problem(404, "not-found");
    await checkKeptLists();
    arrive(today(LOST)());
    expect(await slow).toBeNull();
    expect(await lists()).toEqual(WITHOUT_LOST);
  });

  it("is not asked about when nobody has come in", async () => {
    session.userId = null;
    await checkKeptLists();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await lists()).toEqual(ALL);
  });

  it("goes away when it is sending the marks that says so; they are refused and not sent again", async () => {
    const store = getOfflineStore();
    const mark = (academyId: string, sessionId: string, athleteId: string) =>
      recordMark(store, { source: "owner", userId: USER, academyId, sessionId, athleteId, status: "present" });
    await mark(LOST, "s1", "e1");
    await mark(LOST, "s1", "e2");
    await mark(LOST, "s2", "e1");
    await mark(STAYS, "s3", "e3");
    answers = {
      [LOST]: problem(403, "forbidden"),
      [STAYS]: () => Response.json({ ok: true, data: { results: [{ enrollmentId: "e3", outcome: "applied" }] } }),
    };
    expect(await syncPendingAttendance()).toMatchObject({ sent: 1, failed: 3, remaining: 0, lostClubs: [LOST] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await lists()).toEqual(WITHOUT_LOST);
    const refused = await listFailed(store, USER);
    expect(refused.map(({ academyId, lastError }) => [academyId, lastError])).toEqual(Array(3).fill([LOST, "forbidden"]));
    // Nothing in them says who the gymnast is.
    expect(JSON.stringify(refused)).not.toContain("Gimnasta");
    await syncPendingAttendance();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("stays when only one class is no longer there", async () => {
    await recordMark(getOfflineStore(), {
      source: "owner", userId: USER, academyId: LOST, sessionId: "s1", athleteId: "e1", status: "present",
    });
    expect(await syncPendingAttendance()).toMatchObject({ failed: 1, lostClubs: [] });
    expect(await lists()).toEqual(ALL);
  });
});
