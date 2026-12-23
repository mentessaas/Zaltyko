import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  ownerScope: vi.fn(),
  rateLimit: vi.fn(),
  getGroupClasses: vi.fn(),
  setGroupClasses: vi.fn(),
  previewGroupClassEnrollments: vi.fn(),
  confirmGroupClassEnrollments: vi.fn(),
  addGroupMembershipWithClasses: vi.fn(),
  createAthleteForGroupWithClasses: vi.fn(),
  assignOwnerAthleteToFirstGroupWithClasses: vi.fn(),
  addGroupMembership: vi.fn(),
  createAthleteForGroup: vi.fn(),
  getGroupFee: vi.fn(),
  setGroupFee: vi.fn(),
}));

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.currentUser }));
vi.mock("@/lib/rate-limit", () => ({
  getLimitForRoute: () => ({ limit: 30, window: 60 }),
  getVerifiedTenantRateLimitIdentifier: (_request: Request, organizationId: string) => organizationId,
  rateLimit: mocks.rateLimit,
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.ownerScope }));
vi.mock("@/modules/groups/application/group-class-enrollment-service", () => ({
  getGroupClasses: mocks.getGroupClasses,
  setGroupClasses: mocks.setGroupClasses,
  previewGroupClassEnrollments: mocks.previewGroupClassEnrollments,
  confirmGroupClassEnrollments: mocks.confirmGroupClassEnrollments,
  addGroupMembershipWithClasses: mocks.addGroupMembershipWithClasses,
  createAthleteForGroupWithClasses: mocks.createAthleteForGroupWithClasses,
  assignOwnerAthleteToFirstGroupWithClasses: mocks.assignOwnerAthleteToFirstGroupWithClasses,
}));
vi.mock("@/modules/groups/application/group-fee-service", () => ({ getGroupFee: mocks.getGroupFee, setGroupFee: mocks.setGroupFee }));
vi.mock("@/modules/groups/application/group-membership-service", () => ({
  addGroupMembership: mocks.addGroupMembership,
  createAthleteForGroup: mocks.createAthleteForGroup,
}));
vi.mock("@/modules/groups/application/group-management-service", () => ({ searchGroupAthleteOptions: vi.fn() }));

import { GET as preview, POST as confirm } from "@/app/api/v1/owner/groups/[groupId]/class-enrollments/route";
import { GET as readClasses, PUT as writeClasses } from "@/app/api/v1/owner/groups/[groupId]/classes/route";
import { GET as readFee, PUT as writeFee } from "@/app/api/v1/owner/groups/[groupId]/fee/route";
import { POST as join } from "@/app/api/v1/owner/groups/[groupId]/memberships/route";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG, isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const organizationId = "10000000-0000-4000-8000-000000000001";
const groupId = "20000000-0000-4000-8000-000000000002";
const memberId = "30000000-0000-4000-8000-000000000003";
const userId = "40000000-0000-4000-8000-000000000004";
const athleteId = "60000000-0000-4000-8000-000000000006";
const classTemplateId = "70000000-0000-4000-8000-000000000007";
const actor = { userId, memberId };
const context = { params: Promise.resolve({ groupId }) };

function request(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  return new Request(`https://example.invalid/api/v1/owner/groups/${groupId}/${path}`, {
    method: init.method ?? "GET",
    headers: { origin: "https://example.invalid", "idempotency-key": "group-class-key-01", ...init.headers },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
}

const selection = { organizationId, classTemplateIds: [classTemplateId] };
const pairs = { organizationId, enrollments: [{ athleteId, classTemplateId }] };

beforeEach(() => {
  vi.unstubAllEnvs();
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.currentUser.mockResolvedValue({ id: userId });
  mocks.ownerScope.mockResolvedValue({ organization: { id: organizationId }, member: { id: memberId, role: "owner" } });
  mocks.rateLimit.mockResolvedValue({ success: true });
});

describe("group classes HTTP boundary", () => {
  it("is off unless the flag is exactly true", () => {
    expect(isGroupClassEnrollmentEnabled({})).toBe(false);
    expect(isGroupClassEnrollmentEnabled({ [GROUP_CLASS_ENROLLMENT_ENV_FLAG]: "1" })).toBe(false);
    expect(isGroupClassEnrollmentEnabled({ [GROUP_CLASS_ENROLLMENT_ENV_FLAG]: "true" })).toBe(true);
  });

  it("asks for a session before anything else", async () => {
    mocks.currentUser.mockResolvedValue(null);
    const responses = await Promise.all([
      readClasses(request(`classes?organizationId=${organizationId}`), context),
      writeClasses(request("classes", { method: "PUT", body: selection }), context),
      preview(request(`class-enrollments?organizationId=${organizationId}`), context),
      confirm(request("class-enrollments", { method: "POST", body: pairs }), context),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401]);
    expect(mocks.ownerScope).not.toHaveBeenCalled();
  });

  it("refuses writes from another origin, without a key or with extra fields", async () => {
    const attempts: Array<[number, Request]> = [
      [403, request("classes", { method: "PUT", body: selection, headers: { origin: "https://evil.invalid" } })],
      [400, request("classes", { method: "PUT", body: selection, headers: { "idempotency-key": "short" } })],
      [400, request("classes", { method: "PUT", body: { ...selection, actor } })],
    ];
    for (const [status, attempt] of attempts) expect((await writeClasses(attempt, context)).status).toBe(status);
    const many = Array.from({ length: 101 }, () => ({ athleteId, classTemplateId }));
    expect(
      (await confirm(request("class-enrollments", { method: "POST", body: { organizationId, enrollments: many } }), context)).status
    ).toBe(400);
    expect(mocks.setGroupClasses).not.toHaveBeenCalled();
    expect(mocks.confirmGroupClassEnrollments).not.toHaveBeenCalled();
  });

  it("takes the actor from the session and answers without cache", async () => {
    mocks.setGroupClasses.mockResolvedValue([]);
    mocks.confirmGroupClassEnrollments.mockResolvedValue({ enrollments: [], replayed: false });
    const saved = await writeClasses(request("classes", { method: "PUT", body: selection }), context);
    expect(saved.status).toBe(200);
    expect(saved.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.setGroupClasses).toHaveBeenCalledWith({
      organizationId,
      groupId,
      actor,
      idempotencyKey: "group-class-key-01",
      classTemplateIds: [classTemplateId],
    });
    const confirmed = await confirm(request("class-enrollments", { method: "POST", body: pairs }), context);
    expect(confirmed.status).toBe(201);
    mocks.confirmGroupClassEnrollments.mockResolvedValue({ enrollments: [], replayed: true });
    expect((await confirm(request("class-enrollments", { method: "POST", body: pairs }), context)).status).toBe(200);
  });

  it("passes denials and the closed feature through as problems", async () => {
    mocks.ownerScope.mockRejectedValueOnce(new OperationalError("FORBIDDEN", "Sin acceso", 403));
    expect((await readClasses(request(`classes?organizationId=${organizationId}`), context)).status).toBe(403);
    expect(mocks.getGroupClasses).not.toHaveBeenCalled();
    mocks.previewGroupClassEnrollments.mockRejectedValueOnce(new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no", 503));
    expect((await preview(request(`class-enrollments?organizationId=${organizationId}`), context)).status).toBe(503);
    mocks.rateLimit.mockResolvedValueOnce({ success: false });
    expect((await readClasses(request(`classes?organizationId=${organizationId}`), context)).status).toBe(429);
  });
});

describe("group fee HTTP boundary", () => {
  const body = { organizationId, pricePlanId: classTemplateId };

  it("reads and writes with the session's actor, without cache", async () => {
    mocks.getGroupFee.mockResolvedValue({ available: true, fee: null });
    mocks.setGroupFee.mockResolvedValue({ fee: null });
    const read = await readFee(request(`fee?organizationId=${organizationId}`), context);
    expect([read.status, read.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
    expect(mocks.getGroupFee).toHaveBeenCalledWith({ organizationId, groupId, actor });
    for (const pricePlanId of [classTemplateId, null]) {
      expect((await writeFee(request("fee", { method: "PUT", body: { organizationId, pricePlanId } }), context)).status).toBe(200);
      expect(mocks.setGroupFee).toHaveBeenLastCalledWith({ organizationId, groupId, actor, pricePlanId, idempotencyKey: "group-class-key-01" });
    }
  });

  it("refuses no session, another origin, a missing plan and an amount from the browser", async () => {
    const attempts: Array<[number, Request]> = [
      [403, request("fee", { method: "PUT", body, headers: { origin: "https://evil.invalid" } })],
      [400, request("fee", { method: "PUT", body, headers: { "idempotency-key": "short" } })],
      [400, request("fee", { method: "PUT", body: { organizationId } })],
      [400, request("fee", { method: "PUT", body: { ...body, amountCents: 1 } })],
    ];
    for (const [status, attempt] of attempts) expect((await writeFee(attempt, context)).status).toBe(status);
    mocks.currentUser.mockResolvedValue(null);
    expect((await writeFee(request("fee", { method: "PUT", body }), context)).status).toBe(401);
    expect((await readFee(request(`fee?organizationId=${organizationId}`), context)).status).toBe(401);
    expect(mocks.setGroupFee).not.toHaveBeenCalled();
  });
});

describe("joining a group with the flag on and off", () => {
  const membership = { id: athleteId, groupId, athleteId, startsOn: "2026-12-23", status: "active" };
  const body = { organizationId, athleteId, startsOn: "2026-12-23", status: "active" };

  it("keeps today's service and response while the flag is off", async () => {
    mocks.addGroupMembership.mockResolvedValue(membership);
    const response = await join(request("memberships", { method: "POST", body }), context);
    expect(response.status).toBe(201);
    expect((await response.json()).data).toEqual(membership);
    expect(mocks.addGroupMembershipWithClasses).not.toHaveBeenCalled();
  });

  it("uses the joined transaction and returns the enrollments when it is on", async () => {
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true");
    const enrollments = [{ enrollmentId: memberId, athleteId, classTemplateId, startsOn: "2026-12-23" }];
    const fee = { athleteId, source: "hers", pricePlanId: memberId, amountCents: 4500, currency: "EUR", classesWithoutFee: 0 };
    mocks.addGroupMembershipWithClasses.mockResolvedValue({ result: membership, enrollments, fee });
    mocks.createAthleteForGroupWithClasses.mockResolvedValue({ result: membership, enrollments, fee });
    const existing = await join(request("memberships", { method: "POST", body }), context);
    expect((await existing.json()).data).toEqual({ ...membership, enrollments, fee });
    const created = await join(
      request("memberships", { method: "POST", body: { organizationId, newAthlete: { givenName: "Ana", familyName: "QA" } } }),
      context
    );
    expect((await created.json()).data.enrollments).toEqual(enrollments);
    expect(mocks.addGroupMembership).not.toHaveBeenCalled();
    expect(mocks.createAthleteForGroup).not.toHaveBeenCalled();
  });
});
