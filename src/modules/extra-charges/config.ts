import { isNewUiEnabled } from "@/lib/club-ui/flag";

/**
 * «Cobrar otra cosa» (docs/producto/otros-cobros.md). Server-only. It also needs its table: see `isExtraChargesInstalled`.
 * What is already prepared is read and named with the switch off too: it is money that a family owes.
 */
export const EXTRA_CHARGES_FLAG = "ZALTYKO_EXTRA_CHARGES_ENABLED";

export const isExtraChargesEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean =>
  env[EXTRA_CHARGES_FLAG] === "true" && isNewUiEnabled(env);
