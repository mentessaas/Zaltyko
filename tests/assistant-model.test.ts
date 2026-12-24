import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { askModel, worstCost } from "@/modules/assistant/application/model";

const CANARY = "CANARIO-Lucía";
const request = { system: "s", text: CANARY, schema: z.object({ id: z.string() }), maxTokens: 500 };
const calls: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
let reply: () => Response | Promise<Response>;

const message = (over: Record<string, unknown> = {}) =>
  Response.json(
    {
      id: "msg_1", type: "message", role: "assistant", model: "m", stop_reason: "end_turn", stop_sequence: null,
      content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: '{"id":"today"}' }],
      usage: { input_tokens: 1000, output_tokens: 100 }, ...over,
    },
    { headers: { "request-id": "req_1" } }
  );
const printed = () => JSON.stringify([vi.mocked(console.error).mock.calls, vi.mocked(console.warn).mock.calls, vi.mocked(console.log).mock.calls]);

beforeEach(() => {
  calls.length = 0;
  reply = () => message();
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    return reply();
  });
  for (const level of ["error", "warn", "log"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  vi.stubEnv("ZALTYKO_ASSISTANT_PROVIDER", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "a-key");
  vi.stubEnv("AWS_BEARER_TOKEN_BEDROCK", "");
  // What a server could have in its environment and must not decide anything here.
  vi.stubEnv("ANTHROPIC_BASE_URL", "https://evil.example");
  vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "another-session");
  vi.stubEnv("ANTHROPIC_LOG", "debug");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("The one place that talks to the provider", () => {
  it("goes to Anthropic and stays in the United States, with its own key, without tools and with a fixed shape", async () => {
    const answer = await askModel(request);
    expect(answer).toEqual({
      output: { id: "today" },
      spent: { provider: "anthropic", model: "claude-sonnet-5-5", inputTokens: 1000, outputTokens: 100, costMicros: 3300, requestId: "req_1" },
    });
    const [{ url, headers, body }] = calls as [(typeof calls)[number]];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(headers.get("authorization")).toBe("Bearer a-key");
    expect(JSON.stringify([...headers])).not.toContain("another-session");
    expect(body.inference_geo).toBe("us");
    expect(body).not.toHaveProperty("tools");
    expect(body).not.toHaveProperty("metadata");
    expect(body.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    // The shape is stored apart by the provider: it never has a word of hers.
    expect(JSON.stringify(body.output_config)).not.toContain(CANARY);
  });
  it("goes to Stockholm only when it is named, with its key", async () => {
    vi.stubEnv("ZALTYKO_ASSISTANT_PROVIDER", "bedrock-eu");
    expect(await askModel(request)).toBeNull();
    expect(calls).toHaveLength(0);
    vi.stubEnv("AWS_BEARER_TOKEN_BEDROCK", "aws-key");
    await askModel(request);
    expect(calls[0]!.url).toBe("https://bedrock-mantle.eu-north-1.api.aws/anthropic/v1/messages");
    expect(calls[0]!.headers.get("authorization")).toBe("Bearer aws-key");
    expect(calls[0]!.body.model).toBe("anthropic.claude-sonnet-5-5");
    expect(calls[0]!.body).not.toHaveProperty("inference_geo");
  });
  it.each([
    ["a refusal", () => message({ stop_reason: "refusal", content: [] })],
    ["a cut answer", () => message({ stop_reason: "max_tokens", content: [{ type: "text", text: '{"id":"to' }] })],
    ["one that never fitted", () => message({ stop_reason: "schema_enforcement_failed", content: [] })],
    ["another shape", () => message({ content: [{ type: "text", text: '{"other":1}' }] })],
    ["no JSON", () => message({ content: [{ type: "text", text: CANARY }] })],
  ])("%s is no answer, and what it cost is known", async (_name, response) => {
    reply = response;
    expect(await askModel(request)).toMatchObject({ output: null, spent: { inputTokens: 1000 } });
    expect(printed()).not.toContain(CANARY);
  });
  it.each([400, 401, 429, 500, 529])("an error %i that repeats her text ends here, and is not tried again", async (status) => {
    reply = () => Response.json({ type: "error", error: { type: "x", message: `bad: ${CANARY}` } }, { status });
    const answer = await askModel(request);
    // It answered, so it charged nothing: a wrong key must not empty the purse.
    expect(answer).toMatchObject({ output: null, refused: true, spent: { costMicros: 0 } });
    expect(JSON.stringify(answer)).not.toContain(CANARY);
    expect(calls).toHaveLength(1);
    expect(printed()).not.toContain(CANARY);
  });
  it.each([502, 504])("a gateway that gave up (%i) may have been billed", async (status) => {
    reply = () => new Response(CANARY, { status });
    expect(await askModel(request)).toBeNull();
  });
  it("no network is no answer", async () => {
    reply = () => Promise.reject(new TypeError(`fetch failed ${CANARY}`));
    expect(await askModel(request)).toBeNull();
    expect(calls).toHaveLength(1);
  });
  it("sets apart more than any answer can cost", async () => {
    expect(worstCost({ ...request, text: "ñ".repeat(12_000) })).toBeGreaterThan(24_000 * 2 + 500 * 10);
  });
});
