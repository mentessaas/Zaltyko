import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), send: vi.fn(async (_: Record<string, unknown>) => true) }));
vi.mock("@/db", () => ({ db: { execute: mocks.execute } }));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: mocks.send }));

import { signInHref } from "@/lib/auth/sign-in-href";
import { coachWelcomeEmail, welcomeCoach } from "@/modules/staff/application/coach-welcome";

const ID = "11111111-1111-4111-8111-111111111111";

describe("the welcome of a coach", () => {
  it("is sent once for each membership, by her first name", async () => {
    mocks.execute.mockResolvedValue({ rows: [{ id: ID, club: "Club <Uno>", email: "a@example.invalid", name: "Marta Ruiz" }] });
    expect(await welcomeCoach(ID)).toBe(true);
    const sent = mocks.send.mock.calls[0]![0] as { html: string; text: string; dedupeKey: string };
    expect(sent.dedupeKey).toBe(`coach-welcome:${ID}`);
    expect(sent.html).toContain("Hola Marta,");
    expect(sent.html).toContain("Club &lt;Uno&gt;");
    expect(sent.text).toContain(`/owner/attendance?organizationId=${ID}`);
  });

  it("says nothing to who is not a coach of an open club, and never breaks the acceptance", async () => {
    mocks.send.mockClear();
    mocks.execute.mockResolvedValue({ rows: [] });
    expect(await welcomeCoach(ID)).toBe(false);
    mocks.execute.mockRejectedValue(new Error("down"));
    expect(await welcomeCoach(ID)).toBe(false);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("greets without a name", () => expect(coachWelcomeEmail({ club: "Club", name: null, url: "https://z.test" }).text.startsWith("Hola,")).toBe(true));
});

describe("the sign-in from an email", () => {
  it("keeps the club and the class, and nothing else", () => {
    expect(signInHref("/owner/attendance", { organizationId: ID, sessionId: ID, vista: "x", locationId: "//evil.test" })).toBe(
      `/auth/login?next=${encodeURIComponent(`/owner/attendance?organizationId=${ID}&sessionId=${ID}`)}`
    );
    expect(signInHref("/owner/requests", {})).toBe("/auth/login?next=%2Fowner%2Frequests");
  });
});
