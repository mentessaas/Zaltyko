import type { z } from "zod";

import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

/**
 * The included assistant (door 1 of ADR-0035). Pure contract: switches, limits
 * and who may use each tool. Nothing here touches the database or the model.
 */

/** Exact flags, off by default. The photo has its own: a picture cannot be cleaned on the server. */
export const ASSISTANT_FLAG = "ZALTYKO_ASSISTANT_ENABLED";
export const ASSISTANT_PHOTO_FLAG = "ZALTYKO_ASSISTANT_PHOTO_ENABLED";
/**
 * What cannot work without sending names of minors: a list, a photo, a note
 * about one gymnast and a typed question. Apart from the notice, because their
 * impact assessment leaves a high risk (docs/legal/borradores/evaluacion-impacto-ayudante.md).
 */
export const ASSISTANT_NAMES_FLAG = "ZALTYKO_ASSISTANT_NAMES_ENABLED";

/** Which door to Claude. Both addresses are in the code: an environment variable never decides where data goes. */
export const ASSISTANT_PROVIDER_ENV = "ZALTYKO_ASSISTANT_PROVIDER";
export const PROVIDERS = {
  /** Anthropic's own API, chosen by Elvis on 2026-12-24 (ADR-0035). Kept inside the United States: by default it could answer from anywhere. */
  anthropic: { baseURL: "https://api.anthropic.com", keyEnv: "ANTHROPIC_API_KEY", prefix: "", geo: "us" },
  /** The way out if the transfer to the United States cannot be: Amazon Bedrock in Stockholm. The address already says where. */
  "bedrock-eu": { baseURL: "https://bedrock-mantle.eu-north-1.api.aws/anthropic", keyEnv: "AWS_BEARER_TOKEN_BEDROCK", prefix: "anthropic.", geo: null },
} as const;
export type ProviderId = keyof typeof PROVIDERS;

type Env = Readonly<Record<string, string | undefined>>;

/** Anthropic unless somebody names the other. An unknown name is no provider. */
export function assistantProvider(env: Env = process.env): { id: ProviderId; apiKey: string } | null {
  const id = env[ASSISTANT_PROVIDER_ENV] || "anthropic";
  if (!Object.hasOwn(PROVIDERS, id)) return null;
  const apiKey = env[PROVIDERS[id as ProviderId].keyEnv];
  return apiKey ? { id: id as ProviderId, apiKey } : null;
}

/** Without a key there is no assistant, whatever the flag says. */
export const isAssistantOn = (env: Env = process.env): boolean =>
  env[ASSISTANT_FLAG] === "true" && assistantProvider(env) !== null;
export const isAssistantNamesOn = (env: Env = process.env): boolean =>
  isAssistantOn(env) && env[ASSISTANT_NAMES_FLAG] === "true";
export const isAssistantPhotoOn = (env: Env = process.env): boolean =>
  isAssistantNamesOn(env) && env[ASSISTANT_PHOTO_FLAG] === "true";

/** The words of the screen the owner accepts. Another text is another acceptance: change both at once. */
const TERMS_DATE = "2026-12-26";
/** With who gets the texts, and whether photos go too: any of them changing has to be accepted again. */
export function assistantTerms(env: Env = process.env): string {
  return `${TERMS_DATE}:${assistantProvider(env)?.id ?? "none"}${isAssistantNamesOn(env) ? "+names" : ""}${isAssistantPhotoOn(env) ? "+photo" : ""}`;
}

/** Per academy and month. The money, 1 $, is over twice what 200 uses cost: it stops one club from emptying the purse of all. */
export const ASSISTANT_MONTHLY_USES = 200;
export const ASSISTANT_ACADEMY_COST_MICROS = 1_000_000;
/**
 * All academies together and per month, in millionths of a dollar. Signing up
 * is free, so clubs that do not pay have a purse of their own: a crowd of them
 * never leaves a paying club without assistant.
 */
export const ASSISTANT_BUDGET_MICROS = { paid: 20_000_000, free: 10_000_000 } as const;
export type AssistantPool = keyof typeof ASSISTANT_BUDGET_MICROS;

/** Per person and minute, whatever the network they come from. */
export const ASSISTANT_RATE_LIMIT = { limit: 10, window: 60 } as const;

export const ASSISTANT_TOOLS = ["list", "photo", "notice", "question", "progress_note"] as const;
export type AssistantTool = (typeof ASSISTANT_TOOLS)[number];

/** Open in this installation. The buttons of `question` always are: only typing one needs names. */
export const isToolOpen = (tool: AssistantTool, env: Env = process.env): boolean =>
  tool === "photo" ? isAssistantPhotoOn(env) : tool === "list" || tool === "progress_note" ? isAssistantNamesOn(env) : isAssistantOn(env);

/** The same doors as the screen where each proposal is confirmed. */
export function mayUseTool(tool: AssistantTool, member: OwnerScope["member"]): boolean {
  const { role, locationScopeMode } = member;
  switch (tool) {
    case "list":
    case "photo":
      // As the import: owner or administration with every site.
      return (role === "owner" || role === "admin") && locationScopeMode === "all";
    case "notice":
      return role === "owner" || role === "admin" || role === "manager";
    case "question":
    case "progress_note":
      return role === "owner" || role === "admin" || role === "manager" || role === "coach";
  }
}

/** How a use ended. */
export type AssistantOutcome = "proposed" | "nothing" | "rejected_output" | "model_failed" | "withdrawn";

/** Why it was not even asked. */
export type AssistantRefusal =
  | "role"
  | "not_accepted"
  | "suspended"
  | "academy_cap"
  | "budget"
  | "academy_closed"
  | "access_changed"
  | "health_data";

export type AssistantStatus = {
  /** The owner accepted the text that is on the screen today. */
  accepted: boolean;
  /** Stopped by Zaltyko for this academy. */
  suspended: boolean;
  uses: number;
  limit: number;
};

/** One question to the model. It has no tools and no memory: this is all it gets. */
export type ModelRequest<Output> = {
  system: string;
  /** Already without what must not leave. */
  text: string;
  /** A plain JPEG, in base 64. */
  photo?: string;
  schema: z.ZodType<Output>;
  maxTokens: number;
};
