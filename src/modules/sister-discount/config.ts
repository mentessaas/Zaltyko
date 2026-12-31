import { isNewUiEnabled } from "@/lib/club-ui/flag";

/** Less for the sisters (docs/producto/descuento-hermanas.md). Server-only and with no table of its own. Off, everybody pays her whole fee. */
export const SISTER_DISCOUNT_FLAG = "ZALTYKO_SISTER_DISCOUNT_ENABLED";
export const isSisterDiscountEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => env[SISTER_DISCOUNT_FLAG] === "true" && isNewUiEnabled(env);
