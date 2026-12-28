import { isExtraChargesEnabled } from "@/modules/extra-charges/config";

/**
 * The register of federation licences (docs/producto/licencias.md). Server-only. It also needs its table: see `areLicencesOffered`.
 * It hangs from «Cobrar otra cosa»: what a family owes for a licence is one of those charges.
 */
export const LICENCES_FLAG = "ZALTYKO_LICENCES_ENABLED";

export const areLicencesEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => env[LICENCES_FLAG] === "true" && isExtraChargesEnabled(env);
