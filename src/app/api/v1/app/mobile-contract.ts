/**
 * What the server sends still has everything that the app of the phones uses:
 * this file does not compile otherwise. An app already installed does not
 * change the same day as the server, so taking something away needs time.
 */
import type { FamilyNoticesAcademy } from "@/modules/family-access/application/family-notice-reads";
import type { FamilyHome } from "@/modules/family-portal/application/family-home";
import type { FamilyAcademyFees } from "@/modules/family-portal/application/family-portal-reads";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";
import type { ClubHome } from "@/modules/owner-dashboard/application/club-home";
import type { ClubPending } from "@/modules/owner-dashboard/application/club-pending";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { AthleteList } from "@/modules/owner-directory/application/list-athletes";
import type { PendingFees } from "@/modules/owner-directory/application/pending-fees";
import type { WeekClass } from "@/modules/scheduling/application/club-week";

import type * as App from "../../../../../mobile/lib/club/contracts";

type Sends<Server extends Used, Used> = Server;

export type MobileContract = [
  Sends<ClubClass, App.ClubClass>,
  Sends<ClubPending, App.ClubPending>,
  Sends<WeekClass, App.WeekClass>,
  Sends<ClubHome["groups"][number], App.Club["groups"][number]>,
  Sends<NonNullable<ClubHome["team"]>["people"][number], NonNullable<App.Club["team"]>[number]>,
  Sends<ClubHome["plan"], App.Club["plan"]>,
  Sends<AthleteList, App.AthleteList>,
  Sends<AthleteRecord, App.AthleteRecord>,
  Sends<PendingFees, App.PendingFees>,
  Sends<FamilyHome, Omit<App.FamilyHome, "readAt">>,
  Sends<FamilyAcademyFees, App.FamilyAcademyFees>,
  Sends<FamilyNoticesAcademy, App.FamilyNotices["academies"][number]>,
];
