import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const brevo = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/brevo", () => brevo);

import { db } from "@/db";
import { sendOnce } from "@/lib/email/send-once";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";

describe.skipIf(!disposablePgEnabled)("a message that matters, on disposable PostgreSQL", () => {
  const message = (soon: boolean, key = "send-once-test:1") => ({ key, soon, purpose: "transactional" as const, to: "familia@example.com", template: "send-once-test", subject: "Hola", text: "Hola", html: "<p>Hola</p>" });
  const start = new Date("2027-01-11T10:01:00Z").getTime();
  const at = (minutes: number) => vi.setSystemTime(start + minutes * 60_000);
  const lost = new Error("fetch failed");
  const tries = () => brevo.sendEmail.mock.calls.length;

  beforeAll(assertDisposablePostgres);
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at(0);
    brevo.sendEmail.mockReset().mockRejectedValue(lost);
    await db.execute(sql`delete from public.email_logs where template = 'send-once-test'`);
  });
  afterEach(() => vi.useRealTimers());

  it("waits for the next day when nobody is in a hurry", async () => {
    await expect(sendOnce(message(false))).rejects.toThrow();
    at(60);
    expect(await sendOnce(message(false))).toBe(false);
    expect(tries()).toBe(1);
    at(24 * 60);
    await expect(sendOnce(message(false))).rejects.toThrow();
    expect(tries()).toBe(2);
  });

  it("goes out minutes later when somebody waits for it, and only once", async () => {
    await expect(sendOnce(message(true))).rejects.toThrow();
    at(3);
    expect(await sendOnce(message(true))).toBe(false);
    brevo.sendEmail.mockResolvedValue({ messageId: "1", simulated: false });
    at(15);
    expect(await sendOnce(message(true))).toBe(true);
    at(30);
    expect(await sendOnce(message(true))).toBe(true);
    expect(tries()).toBe(2);
  });

  it("does not try all day, and does not run over one that is going out", async () => {
    for (let round = 0; round < 20; round += 1) {
      at(round * 15);
      await sendOnce(message(true)).catch(() => false);
    }
    // Six in a row, and the one of the day.
    expect(tries()).toBe(7);
    await db.execute(sql`insert into public.email_logs (to_email, subject, template, status, metadata, created_at)
      values ('familia@example.com', 'Hola', 'send-once-test', 'pending', ${JSON.stringify({ dedupeKey: "send-once-test:2:x" })}::jsonb, ${new Date().toISOString()}::timestamptz)`);
    expect(await sendOnce(message(true, "send-once-test:2"))).toBe(false);
    expect(tries()).toBe(7);
  });
});
