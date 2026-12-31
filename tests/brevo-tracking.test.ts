import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ getFeatureReadiness: () => ({ ready: true, missing: [] }), isDevelopment: () => false, isTest: () => true }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { sendEmail } from "@/lib/brevo";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("asks that nobody is followed by name", async () => {
  vi.stubEnv("BREVO_API_KEY", "test");
  vi.stubEnv("BREVO_SENDER_EMAIL", "hola@example.com");
  vi.stubEnv("BREVO_SENDER_NAME", "Zaltyko");
  const fetched = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ messageId: "1" }), { status: 201 }));
  vi.stubGlobal("fetch", fetched);
  await sendEmail({ to: "familia@example.com", subject: "Hola", html: "<p>Hola</p>", replyTo: "hola@example.com" });
  expect(JSON.parse(String(fetched.mock.calls[0]![1].body)).to).toEqual([{ email: "familia@example.com", contactPixelTrackingConsent: false }]);
});
