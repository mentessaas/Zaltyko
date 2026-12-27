import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { isClassBuilderEnabled } from "@/modules/class-builder/config";

/**
 * The season of a group (docs/producto/temporada-del-grupo.md). Server-only. Each of its days is a class of «Prepárame la
 * clase», so it does not exist without it. It also needs its table: see `isSeasonInstalled`.
 */
export const GROUP_SEASON_FLAG = "ZALTYKO_GROUP_SEASON_ENABLED";

export function isGroupSeasonEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[GROUP_SEASON_FLAG] === "true" && isClassBuilderEnabled(env) && isNewUiEnabled(env);
}
