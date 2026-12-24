// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "marta" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  }),
}));

import { OfflineAttendanceBoot } from "@/components/attendance/OfflineAttendanceBoot";
import { getOfflineStore, LAST_USER_KEY } from "@/lib/offline-attendance/runtime";
import { saveSnapshot } from "@/lib/offline-attendance/snapshot";

let answer: () => Response;
const fetchMock = vi.fn(async () => answer());
const lists = async () => (await getOfflineStore().listSnapshots()).length;

beforeEach(async () => {
  localStorage.setItem(LAST_USER_KEY, "marta");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  await saveSnapshot(getOfflineStore(), {
    source: "owner", academyId: "org", userId: "marta", date: "2026-12-24", generatedAt: new Date().toISOString(), sessions: [],
  });
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  await getOfflineStore().clearAll();
});

const no = () => Response.json({ type: "https://zaltyko.com/problems/not-found" }, { status: 404 });

it("any page forgets the list of a club that is no longer hers", async () => {
  answer = no;
  render(<OfflineAttendanceBoot />);
  await waitFor(async () => expect(await lists()).toBe(0));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("also a page that was left open, when somebody comes back to it or the signal does", async () => {
  answer = () => new Response("", { status: 503 });
  render(<OfflineAttendanceBoot />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(await lists()).toBe(1);
  document.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(await lists()).toBe(1);
  answer = no;
  window.dispatchEvent(new Event("online"));
  await waitFor(async () => expect(await lists()).toBe(0));
});
