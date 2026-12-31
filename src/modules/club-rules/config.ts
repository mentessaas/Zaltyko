import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { mayUseBusinessWeek } from "@/modules/business-week/config";

/** The rules of each club (docs/producto/reglas-del-club.md). Server-only and with no table of its own. Off, everything is as it was. */
export const CLUB_RULES_FLAG = "ZALTYKO_CLUB_RULES_ENABLED";
export const isClubRulesEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => env[CLUB_RULES_FLAG] === "true" && isNewUiEnabled(env);
/** They change what every family is asked and charged: only for who runs the whole club. */
export const isClubRulesOffered = (member: Parameters<typeof mayUseBusinessWeek>[0]): boolean => isClubRulesEnabled() && mayUseBusinessWeek(member);
