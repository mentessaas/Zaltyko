import { isNewUiEnabled } from "@/lib/club-ui/flag";

/**
 * «Tu semana» (docs/producto/tu-semana-del-negocio.md): one thing to do for whoever runs the club, three a week at most.
 * Server-only. It has no table of its own.
 */
export const BUSINESS_WEEK_FLAG = "ZALTYKO_BUSINESS_WEEK_ENABLED";

export function isBusinessWeekEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[BUSINESS_WEEK_FLAG] === "true" && isNewUiEnabled(env);
}

export const BUSINESS_WEEK_PAGE = "/owner/semana";

/** It talks of money and of families: whoever sees both, in every site of the club. */
export const mayUseBusinessWeek = (member: Readonly<{ role: string; locationScopeMode: string }> | null | undefined): boolean =>
  Boolean(member && (member.role === "owner" || member.role === "admin") && member.locationScopeMode === "all");
/** For the menu, the page, the email and the route: all of them ask the same. */
export const isBusinessWeekOffered = (member: Parameters<typeof mayUseBusinessWeek>[0]): boolean => isBusinessWeekEnabled() && mayUseBusinessWeek(member);
