import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn(), command: vi.fn(), signup: vi.fn(), write: vi.fn(), act: vi.fn(), camp: vi.fn(), mail: vi.fn(), mails: vi.fn(), run: vi.fn(), limit: vi.fn(), user: vi.fn(), scope: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => unknown) => void work() }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.limit, getClientIdentifier: () => "ip", getAddressHashRateLimitIdentifier: () => "hash", getVerifiedTenantRateLimitIdentifier: () => "tenant", getLimitForRoute: () => ({ limit: 1, window: 1 }),
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/cron-lease", () => ({ runCronWithLease: async (_: string, job: () => unknown) => ({ acquired: true, value: await job() }) }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/camps/application/camps", () => ({ createCamp: mocks.create, commandCamp: mocks.command, commandSignup: mocks.signup }));
vi.mock("@/modules/camps/application/signups", () => ({ createSignup: mocks.write, actOnPlace: mocks.act, readPublicCamp: mocks.camp }));
vi.mock("@/modules/camps/application/rounds", () => ({ deliverCampMail: mocks.mail, deliverCampMails: mocks.mails, runCampMails: mocks.run }));

import { POST as cron } from "@/app/api/cron/camps/route";
import { POST as act } from "@/app/api/public/camps/[key]/route";
import { POST as signUp } from "@/app/api/public/camps/route";
import { POST as command } from "@/app/api/v1/owner/camps/[campId]/route";
import { POST as signup } from "@/app/api/v1/owner/camps/[campId]/signups/[signupId]/route";
import { POST as create } from "@/app/api/v1/owner/camps/route";

const ID = "a0000000-0000-4000-8000-000000000001";
const KEY = "b".repeat(32);
const family = { campToken: "a".repeat(32), submissionId: ID, contactName: "Marta", contactEmail: "m@example.com", contactPhone: null, athleteGivenName: "Leire", athleteBirthYear: 2018, ours: true, privacyConsent: true, website: null };
const camp = { sport: "gr", name: "Campus", place: null, startsOn: "2027-03-22", endsOn: "2027-03-26", opensAt: "09:00", closesAt: "14:00", decideOn: "2027-03-12", priceCents: 0, costCents: null, places: 20, minimum: 10, ageFrom: 5, ageTo: 14, bring: null, outsiders: true, showsPlan: true, day: [], week: [] };
const request = (body: unknown, origin = "https://zaltyko.test") => new Request("https://zaltyko.test/api", { method: "POST", headers: { origin, host: "zaltyko.test", "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
const asked = { params: Promise.resolve({ campId: ID, signupId: ID }) };
const keyed = { params: Promise.resolve({ key: KEY }) };

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.limit.mockResolvedValue({ success: true });
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.scope.mockResolvedValue({ organization: { id: ID } });
  mocks.create.mockResolvedValue("new");
  mocks.command.mockResolvedValue(["s1", "s2"]);
  mocks.signup.mockResolvedValue([]);
  mocks.camp.mockResolvedValue({});
  mocks.write.mockResolvedValue({ id: "s", replayed: false });
  mocks.act.mockResolvedValue({ state: "out", tell: ["next"] });
  mocks.run.mockResolvedValue({ off: false, sent: 1 });
  vi.stubEnv("CRON_SECRET", "a-secret-of-this-test-only");
});
afterEach(() => vi.unstubAllEnvs());

it("publishes, decides and writes to who has to know", async () => {
  const made = await create(request({ organizationId: ID, clientRequestId: ID, camp }));
  expect([made.status, (await made.json()).data, made.headers.get("cache-control")]).toEqual([201, { id: "new" }, "private, no-store"]);
  const gone = await command(request({ organizationId: ID, version: 1, action: "go" }), asked);
  expect([(await gone.json()).data, mocks.mails.mock.calls]).toEqual([{ told: 2 }, [[["s1", "s2"]]]]);
  expect((await signup(request({ organizationId: ID, action: "paid" }), asked)).status).toBe(200);
  expect(mocks.mails).toHaveBeenCalledTimes(1);
});
it("keeps out who is not signed in, another web and what makes no sense, before asking for the club", async () => {
  mocks.user.mockResolvedValue(null);
  expect((await create(request({ organizationId: ID, clientRequestId: ID, camp }))).status).toBe(401);
  mocks.user.mockResolvedValue({ id: "u" });
  expect((await command(request({ organizationId: ID, version: 1, action: "go" }, "https://otra.example"), asked)).status).toBe(403);
  const wrong = await create(request({ organizationId: ID, clientRequestId: ID, camp: { ...camp, minimum: 30 } }));
  expect([wrong.status, (await wrong.json()).detail]).toEqual([400, "El mínimo no puede pasar de las plazas."]);
  expect((await command(request({ organizationId: ID, version: 1, action: "delete" }), asked)).status).toBe(400);
  expect((await signup(request({ organizationId: ID, action: "paid" }), { params: Promise.resolve({ campId: "x", signupId: ID }) })).status).toBe(400);
  expect(mocks.scope).not.toHaveBeenCalled();
});
it("signs a family up once, and says the same to a robot without keeping anything", async () => {
  expect((await signUp(request(family))).status).toBe(201);
  mocks.write.mockResolvedValue({ id: "s", replayed: true });
  await signUp(request(family));
  expect(mocks.mail.mock.calls).toEqual([["s"]]);
  mocks.write.mockClear();
  expect((await signUp(request({ ...family, website: "x" }))).status).toBe(201);
  expect((await signUp(request(family, "https://otra.example"))).status).toBe(403);
  expect((await signUp(request("x".repeat(9000)))).status).toBe(413);
  expect((await signUp(request({ ...family, privacyConsent: false }))).status).toBe(400);
  mocks.camp.mockResolvedValue(null);
  expect((await signUp(request(family))).status).toBe(404);
  mocks.limit.mockResolvedValue({ success: false });
  expect((await signUp(request(family))).status).toBe(429);
  expect(mocks.write).not.toHaveBeenCalled();
});
it("lets the family of a place give it up, and writes to whoever gets it", async () => {
  expect((await (await act(request({ action: "leave" }), keyed)).json()).data).toEqual({ state: "out" });
  expect([mocks.act.mock.calls, mocks.mails.mock.calls]).toEqual([[[KEY, "leave"]], [[["next"]]]]);
  expect((await act(request({ action: "pay" }), keyed)).status).toBe(400);
});
it("tries the emails again only for who knows the secret", async () => {
  expect((await cron(new Request("https://zaltyko.test/api/cron/camps", { method: "POST" }))).status).toBe(401);
  const run = await cron(new Request("https://zaltyko.test/api/cron/camps", { method: "POST", headers: { authorization: "Bearer a-secret-of-this-test-only" } }));
  expect((await run.json()).data).toEqual({ off: false, sent: 1 });
});
