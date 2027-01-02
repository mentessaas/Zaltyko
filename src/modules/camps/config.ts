import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { mayUseBusinessWeek } from "@/modules/business-week/config";

/**
 * The camp that is ready (docs/producto/campus.md). Server-only, and off by default. It needs the tables of
 * docs/deployment/candidates/20261231220000_camps_candidate.sql. Off, nothing of it is seen and its pages answer 404.
 */
export const CAMPS_FLAG = "ZALTYKO_CAMPS_ENABLED";
export const isCampsEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => env[CAMPS_FLAG] === "true" && isNewUiEnabled(env);
/** It has the money of the club and the contacts of families: whoever runs the whole club. */
export const mayRunCamps = mayUseBusinessWeek;
