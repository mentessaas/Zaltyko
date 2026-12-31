/** The instalments that a family has ahead. Only for the account that pays for that home, and only of the gymnasts it can see. */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { familyCanViewFees } from "@/modules/family-portal/application/family-portal-sql";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { readSisterPercents } from "@/modules/sister-discount/application/sister-discount";
import { less } from "@/modules/sister-discount/domain/sister-discount";

import { comingFor, type ComingInstalment } from "../domain/season-fee";
import { isSeasonFeesOffered, readSeasonFees } from "./agreed";

export interface FamilyInstalments {
  athleteId: string;
  name: string;
  season: string;
  currency: string;
  coming: ComingInstalment[];
}

/** By academy. As every reading of the portal, it finds out by itself what this account may see, and the query checks it again. */
export async function getFamilyInstalments({ userId, now = new Date() }: { userId: string; now?: Date }): Promise<Record<string, FamilyInstalments[]>> {
  if (!(await isSeasonFeesOffered())) return {};
  const paying = (await resolveFamilyPortalAccess({ userId, now })).academies.filter(({ feeFamilyIds, athletes }) => feeFamilyIds.length && athletes.length);
  const all: Record<string, FamilyInstalments[]> = {};
  for (const { organizationId, feeFamilyIds, athletes, timezone } of paying) {
    const today = todayIn(timezone, now);
    const fees = new Map([...(await readSeasonFees(db, organizationId))].flatMap(([groupId, { fee }]) => (fee && fee.to >= today.slice(0, 7) ? [[groupId, fee] as const] : [])));
    if (!fees.size) continue;
    const { rows } = await db.execute(sql`
      select member.group_id::text as "groupId", member.athlete_id::text as "athleteId", member.starts_on::text as since,
        coalesce((select jsonb_agg(extra.name) from zaltyko.extra_charges as extra where extra.organization_id = member.organization_id
          and extra.athlete_id = member.athlete_id and extra.kind = 'other' and lower(extra.name) like 'curso %'), '[]') as has
      from zaltyko.group_memberships as member
      where member.organization_id = ${organizationId}::uuid and member.status in ('pending', 'active', 'paused')
        and member.group_id = any(${sqlUuidArray([...fees.keys()])}) and member.athlete_id = any(${sqlUuidArray(athletes.map(({ athleteId }) => athleteId))})
        and exists (select 1 from zaltyko.family_members as kin where kin.organization_id = member.organization_id and kin.athlete_id = member.athlete_id
          and kin.family_id = any(${sqlUuidArray([...feeFamilyIds])}) and kin.ends_on is null
          and ${familyCanViewFees({ userId, now, organizationRef: sql`kin.organization_id`, familyRef: sql`kin.family_id` })})
    `);
    // What it is today: if a sister leaves, or the club changes it, the ones to come change too.
    const percents = await readSisterPercents(db, organizationId, today.slice(0, 7), [...feeFamilyIds]);
    const found = (rows as Array<{ groupId: string; athleteId: string; since: string; has: string[] }>).flatMap((one): FamilyInstalments[] => {
      const fee = fees.get(one.groupId)!;
      const coming = comingFor(fee, one, today).map((next) => ({ ...next, cents: less(next.cents, percents.get(one.athleteId)) }));
      return coming.length ? [{ athleteId: one.athleteId, name: athletes.find(({ athleteId }) => athleteId === one.athleteId)!.displayName, season: fee.season, currency: fee.currency, coming }] : [];
    });
    if (found.length) all[organizationId] = found.sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
  return all;
}
