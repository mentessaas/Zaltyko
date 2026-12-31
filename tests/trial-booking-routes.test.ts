import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn(), act: vi.fn(), confirm: vi.fn(), mail: vi.fn(), run: vi.fn(), offered: vi.fn(), link: vi.fn(), limit: vi.fn(), announce: vi.fn(), user: vi.fn(), scope: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => unknown) => void work() }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.limit, getClientIdentifier: () => "ip", getAddressHashRateLimitIdentifier: () => "hash", getVerifiedTenantRateLimitIdentifier: () => "tenant",
  rateLimitExceededResponse: () => new Response(null, { status: 429, headers: {} }),
}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/cron-lease", () => ({ runCronWithLease: async (_: string, job: () => unknown) => ({ acquired: true, value: await job() }) }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/admissions/application/admission-requests", () => ({ LINK_NOT_RECEIVING_MESSAGE: "No.", resolveAdmissionLink: mocks.link }));
vi.mock("@/modules/trial-booking/application/storage", () => ({ isTrialBookingOffered: mocks.offered }));
vi.mock("@/modules/trial-booking/application/bookings", () => ({ createBooking: mocks.create, actOnBooking: mocks.act, confirmBooking: mocks.confirm, unavailable: () => new OperationalError("FEATURE_NOT_AVAILABLE", "No.", 503) }));
vi.mock("@/modules/trial-booking/application/rounds", () => ({ deliverBookingMail: mocks.mail, runTrialBookings: mocks.run }));
vi.mock("@/modules/user-notices/application/club-notices", () => ({ announceTrialBooking: mocks.announce }));

import { GET as cron } from "@/app/api/cron/trial-bookings/route";
import { POST as act } from "@/app/api/public/trial-bookings/[key]/route";
import { POST as create } from "@/app/api/public/trial-bookings/route";
import { POST as confirm } from "@/app/api/v1/owner/trial-requests/[requestId]/booking/route";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ID = "a0000000-0000-4000-8000-000000000001";
const KEY = "b".repeat(32);
const good = { linkToken: "a".repeat(32), submissionId: ID, contactName: "Marta", contactEmail: "m@example.com", contactPhone: null, athleteGivenName: "Mía", athleteBirthYear: 2019, privacyConsent: true, website: null, sport: "gr", experience: "none", want: { kind: "book", groupId: ID, sessionId: ID } };
const request = (path: string, body: unknown, origin = "https://zaltyko.test") => new Request(`https://zaltyko.test${path}`, { method: "POST", headers: { origin, host: "zaltyko.test", "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
const book = (body: unknown, origin?: string) => create(request("/api/public/trial-bookings", body, origin));
const press = (body: unknown, origin?: string) => act(request(`/api/public/trial-bookings/${KEY}`, body, origin), { params: Promise.resolve({ key: KEY }) });
const yes = (body: unknown, origin?: string) => confirm(request(`/api/v1/owner/trial-requests/${ID}/booking`, body, origin), { params: Promise.resolve({ requestId: ID }) });

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.limit.mockResolvedValue({ success: true });
  mocks.offered.mockResolvedValue(true);
  mocks.link.mockResolvedValue({ linkId: "link", organizationId: "club" });
  mocks.create.mockResolvedValue({ requestId: "r", bookingId: "b", state: "sent", replayed: false });
  mocks.act.mockResolvedValue({ requestId: "r", bookingId: "b", state: "accepted", proved: false });
  mocks.confirm.mockResolvedValue("b");
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue({ organization: { id: "club" } });
  mocks.run.mockResolvedValue({ sent: 1 });
  vi.stubEnv("CRON_SECRET", "a-secret-of-this-test-only");
});
afterEach(() => vi.unstubAllEnvs());

it("books in the club of the link, and writes and tells once", async () => {
  const response = await book(good);
  expect([response.status, response.headers.get("cache-control"), (await response.json()).data]).toEqual([201, "private, no-store", { sent: true }]);
  expect(mocks.create).toHaveBeenCalledWith("club", expect.objectContaining({ contactEmail: "m@example.com" }));
  expect([mocks.mail.mock.calls, mocks.announce.mock.calls]).toEqual([[["b"]], []]);
  mocks.create.mockResolvedValue({ requestId: "r", bookingId: "b", state: "sent", replayed: true });
  await book(good);
  expect(mocks.mail).toHaveBeenCalledTimes(1);
});
it("keeps out other origins, robots, what is too big and what makes no sense, before looking for the club", async () => {
  expect((await book(good, "https://otra.example")).status).toBe(403);
  expect((await book({ ...good, website: "x" })).status).toBe(201);
  expect((await book("x".repeat(9000))).status).toBe(413);
  for (const bad of ["{", null, {}, { ...good, organizationId: ID }]) expect((await book(bad)).status).toBe(400);
  expect(mocks.link).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
});
it("limits by network, by address and by link, and says the same of every link that does not work", async () => {
  for (const allowed of [0, 1, 2]) {
    mocks.limit.mockReset();
    for (let n = 0; n < allowed; n += 1) mocks.limit.mockResolvedValueOnce({ success: true });
    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await book(good)).status, String(allowed)).toBe(429);
  }
  mocks.limit.mockResolvedValue({ success: true });
  mocks.link.mockResolvedValue(null);
  expect((await book(good)).status).toBe(404);
  mocks.offered.mockResolvedValue(false);
  expect((await book(good)).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
});
it("lets the family act on its booking, and the club hears only of what it has to do", async () => {
  expect((await press({ action: "accept" })).status).toBe(200);
  expect(mocks.act).toHaveBeenCalledWith(KEY, { action: "accept" });
  expect(mocks.announce).toHaveBeenCalledWith("r", "accepted");
  mocks.announce.mockReset();
  mocks.act.mockResolvedValue({ requestId: "r", bookingId: "b", state: "cancelled", proved: false });
  expect((await press({ action: "cancel" })).status).toBe(200);
  expect(mocks.announce).not.toHaveBeenCalled();
  mocks.act.mockResolvedValue({ requestId: "r", bookingId: "b", state: "booked", proved: true });
  await press({ action: "move", sessionId: ID });
  expect(mocks.announce).toHaveBeenCalledWith("r", "booked");
  expect((await press({ action: "drop" })).status).toBe(400);
  expect((await press({ action: "cancel" }, "https://otra.example")).status).toBe(403);
  mocks.act.mockRejectedValue(new OperationalError("NOT_FOUND", "No.", 404));
  expect((await press({ action: "cancel" })).status).toBe(404);
});
it("takes the yes of the club only from somebody of it", async () => {
  expect((await yes({ organizationId: ID, version: 2 })).status).toBe(200);
  expect(mocks.confirm).toHaveBeenCalledWith({ scope: { organization: { id: "club" } }, userId: "u", requestId: ID, version: 2 });
  expect((await yes({ organizationId: ID, version: 2 }, "https://otra.example")).status).toBe(403);
  for (const bad of [{}, { organizationId: ID }]) expect((await yes(bad)).status).toBe(400);
  mocks.scope.mockRejectedValue(new OperationalError("FORBIDDEN", "No.", 403));
  expect((await yes({ organizationId: ID, version: 2 })).status).toBe(403);
  mocks.user.mockResolvedValue(null);
  expect((await yes({ organizationId: ID, version: 2 })).status).toBe(401);
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
});
it("does its round only for whoever has the secret", async () => {
  const ask = (secret?: string) => cron(new Request("https://zaltyko.test/api/cron/trial-bookings", { headers: secret ? { authorization: `Bearer ${secret}` } : {} }));
  expect((await ask()).status).toBe(401);
  expect((await ask("other")).status).toBe(401);
  expect(mocks.run).not.toHaveBeenCalled();
  expect((await ask("a-secret-of-this-test-only")).status).toBe(200);
});
