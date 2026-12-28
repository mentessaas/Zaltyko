import { describe, expect, it } from "vitest";

import { contractRefund, withdrawalDeadline } from "@/modules/saas-billing/domain/contract-withdrawal";

describe("the last moment to withdraw", () => {
  it.each([
    ["a normal day: day 14 ends in Madrid, not in UTC", "2026-11-02T09:00:00Z", "2026-11-16T22:59:59.999Z"],
    ["late at night in UTC it is already the next day in Madrid", "2026-11-02T23:30:00Z", "2026-11-17T22:59:59.999Z"],
    ["a Saturday moves to Monday", "2026-11-07T09:00:00Z", "2026-11-23T22:59:59.999Z"],
    ["a holiday moves to the next working day", "2026-12-23T09:00:00Z", "2027-01-07T22:59:59.999Z"],
    ["Good Friday moves to Monday", "2027-03-12T09:00:00Z", "2027-03-29T21:59:59.999Z"],
    ["across the change of hour in March", "2027-03-16T09:00:00Z", "2027-03-30T21:59:59.999Z"],
  ])("%s", (_name, contractedAt, deadline) => {
    expect(withdrawalDeadline(new Date(contractedAt)).toISOString()).toBe(deadline);
  });
});

describe("what is given back", () => {
  const month = { paidCents: 2900, periodStartedAt: new Date("2027-01-01T10:00:00Z"), periodEndsAt: new Date("2027-02-01T10:00:00Z") };

  it.each([
    ["the same day, everything", "2027-01-01T18:00:00Z", 0, 2900],
    ["a day counts when it is over", "2027-01-02T09:59:59Z", 0, 2900],
    ["five days", "2027-01-06T12:00:00Z", 5, 2432],
    ["the last day of the term", "2027-01-15T22:00:00Z", 14, 1590],
  ])("%s", (_name, at, usedDays, refundCents) => {
    expect(contractRefund({ ...month, at: new Date(at) })).toEqual({ paidCents: 2900, usedDays, totalDays: 31, refundCents });
  });

  it("never more than what was paid, nor less than nothing", () => {
    expect(contractRefund({ ...month, at: new Date("2026-12-31T10:00:00Z") }).refundCents).toBe(2900);
    expect(contractRefund({ ...month, at: new Date("2027-06-01T10:00:00Z") }).refundCents).toBe(0);
    expect(contractRefund({ ...month, paidCents: 0, at: new Date("2027-01-03T10:00:00Z") }).refundCents).toBe(0);
  });

  it("counts a year by its own days", () => {
    expect(contractRefund({ paidCents: 29000, periodStartedAt: new Date("2027-01-01T10:00:00Z"), periodEndsAt: new Date("2028-01-01T10:00:00Z"), at: new Date("2027-01-11T11:00:00Z") }))
      .toEqual({ paidCents: 29000, usedDays: 10, totalDays: 365, refundCents: 28205 });
  });
});
