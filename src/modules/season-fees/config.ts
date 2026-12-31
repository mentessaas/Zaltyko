import { isExtraChargesEnabled } from "@/modules/extra-charges/config";

/** A group that pays the whole course in instalments (docs/producto/curso-a-plazos.md). Server-only and with no table of its own: each instalment is a charge besides the month. */
export const SEASON_FEES_FLAG = "ZALTYKO_SEASON_FEES_ENABLED";
export const isSeasonFeesEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => env[SEASON_FEES_FLAG] === "true" && isExtraChargesEnabled(env);
