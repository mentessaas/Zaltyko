/* eslint-disable no-console */
/**
 * How much health the filter of the assistant misses, and how much it takes for health and is not. No model, no network.
 *
 *   pnpm exec tsx scripts/assistant-eval/health.ts [file.json]
 *
 * The texts are invented, by writers who did not know the filter. Once its words are changed because of them they stop being
 * a fair measure and only guard against going back: for a number that means something, write new ones.
 */
import { readFileSync } from "node:fs";

import { holdHealth, mentionsHealth } from "@/modules/assistant/domain/minimise";

export type HealthTexts = Record<"list_health" | "text_health" | "list_clean" | "text_clean", string[]>;
const isHeld = (line: string) => holdHealth(line).held.length > 0;

/** What the filter gets wrong, by kind. */
export const mistakes = (texts: HealthTexts): HealthTexts => ({
  list_health: texts.list_health.filter((line) => !isHeld(line)),
  text_health: texts.text_health.filter((text) => !mentionsHealth(text)),
  list_clean: texts.list_clean.filter(isHeld),
  text_clean: texts.text_clean.filter(mentionsHealth),
});

if (process.argv[1]?.endsWith("health.ts")) {
  const texts = JSON.parse(readFileSync(process.argv[2] ?? "scripts/assistant-eval/health-texts.json", "utf8")) as HealthTexts;
  for (const [kind, wrong] of Object.entries(mistakes(texts))) {
    console.log(`${kind}: ${wrong.length} wrong of ${texts[kind as keyof HealthTexts].length}`);
    for (const text of wrong) console.log(`   ${text}`);
  }
}
