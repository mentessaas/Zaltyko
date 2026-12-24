import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

import { assistantProvider, PROVIDERS, type ModelRequest } from "../domain/assistant";
import type { Spent } from "./storage";

/**
 * The only place that talks to the provider. One question, one answer with a
 * fixed shape: no tools, no memory, no retries. Whatever goes wrong comes out
 * as `null`: a provider's error can repeat the text it was sent.
 */

/**
 * Chosen with scripts/assistant-eval (docs/producto/ayudante.md): the small one
 * named other gymnasts in a note. Dollars per million tokens = millionths per token.
 */
export const ASSISTANT_MODEL = { id: "claude-sonnet-5-5", input: 2, output: 10 } as const;
/** Staying in one country or region costs 10 % more in both. Whole numbers, so 3,300 is not 3,300.0000000001. */
const REGIONAL_PERCENT = 110;

export type ModelAnswer<Output> = {
  output: Output | null;
  spent: Spent;
  /** The provider said no before working: nothing was charged. */
  refused?: true;
};

const cost = (inputTokens: number, outputTokens: number) =>
  Math.ceil(((inputTokens * ASSISTANT_MODEL.input + outputTokens * ASSISTANT_MODEL.output) * REGIONAL_PERCENT) / 100);

/** More than any answer of this size can cost: two tokens per letter, and a photo at its largest. */
export const worstCost = (request: ModelRequest<unknown>): number =>
  cost(2 * (request.system.length + request.text.length) + 2_000 + (request.photo ? 5_000 : 0), request.maxTokens);

/** Vercel ends the function at 60 seconds; this ends before, so the second audit line is written. */
const TIMEOUT_MS = 45_000;

export async function askModel<Output>(request: ModelRequest<Output>): Promise<ModelAnswer<Output> | null> {
  const provider = assistantProvider();
  if (!provider) return null;
  const { baseURL, prefix, geo } = PROVIDERS[provider.id];
  const model = `${prefix}${ASSISTANT_MODEL.id}`;
  try {
    const client = new Anthropic({
      apiKey: provider.apiKey,
      // Everything that the SDK would read from the environment is said here.
      authToken: null,
      baseURL,
      maxRetries: 0,
      timeout: TIMEOUT_MS,
      logLevel: "off",
    });
    const message = await client.messages.create({
      model,
      max_tokens: request.maxTokens,
      ...(geo ? { inference_geo: geo } : {}),
      system: request.system,
      output_config: { effort: "low", format: zodOutputFormat(request.schema) },
      messages: [
        {
          role: "user",
          content: [
            ...(request.photo
              ? [{ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: request.photo } }]
              : []),
            { type: "text", text: request.text },
          ],
        },
      ],
    });
    const { usage } = message;
    const inputTokens = usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
    const spent: Spent = {
      provider: provider.id,
      model,
      inputTokens,
      outputTokens: usage.output_tokens,
      costMicros: cost(inputTokens, usage.output_tokens),
      requestId: message._request_id ?? null,
    };
    // A refusal, a cut answer or one that never matched the shape is no answer.
    if (message.stop_reason !== "end_turn") return { output: null, spent };
    const text = message.content.findLast((block) => block.type === "text")?.text ?? "";
    return { output: read(request.schema, text), spent };
  } catch (error) {
    // An error of the provider is a bill of nothing. Silence is not, nor a gateway that got tired of waiting (502, 504):
    // it may have worked and nobody heard it.
    if (error instanceof Anthropic.APIError && typeof error.status === "number" && ![502, 504].includes(error.status)) {
      return { output: null, spent: { provider: provider.id, model, inputTokens: 0, outputTokens: 0, costMicros: 0, requestId: error.requestID ?? null }, refused: true };
    }
    return null;
  }
}

function read<Output>(schema: z.ZodType<Output>, text: string): Output | null {
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
