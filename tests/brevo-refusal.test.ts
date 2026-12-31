import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/env", async (original) => ({ ...(await original<object>()), getFeatureReadiness: () => ({ ready: true, missing: [] }) }));

import { sendEmail } from "@/lib/brevo";

const message = { to: "qa@example.invalid", subject: "Hola", html: "<p>Hola</p>", replyTo: "hola@example.invalid" };
afterEach(() => vi.unstubAllGlobals());

it.each([
  ["no credits, said with a 400", 400, '{"code":"not_enough_credits","message":"private words"}', "BREVO_API_ERROR:402"],
  ["another 400", 400, '{"code":"invalid_parameter","message":"qa@example.invalid"}', "BREVO_API_ERROR:400"],
  ["an answer that is not JSON", 503, "<html>", "BREVO_API_ERROR:503"],
])("%s", async (_, status, body, said) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
  await expect(sendEmail(message)).rejects.toThrow(new Error(said));
});
