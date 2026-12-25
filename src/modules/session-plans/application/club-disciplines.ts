import { sql } from "drizzle-orm";

import { db } from "@/db";
import { PLAN_DISCIPLINES, type PlanDiscipline } from "@/modules/session-plans/domain/session-plan";

/** The club says «artística» without saying which: then it is both. */
const OF_THE_CLUB: Record<string, readonly PlanDiscipline[]> = {
  artistic: ["gaf", "gam"],
  artistic_female: ["gaf"],
  artistic_male: ["gam"],
  rhythmic: ["gr"],
};

/** What a plan of this club can be about: what it said it trains or, if that tells nothing, all of them. */
export async function clubPlanDisciplines(organizationId: string): Promise<PlanDiscipline[]> {
  const result = await db.execute(sql`
    select distinct profile.discipline_key as key
      from zaltyko.organization_sports as sport
      join zaltyko.sport_profiles as profile on profile.id = sport.sport_profile_id
     where sport.organization_id = ${organizationId}::uuid and sport.status = 'active'
     limit 50
  `);
  const trained = new Set((result.rows as Array<{ key: string }>).flatMap(({ key }) => OF_THE_CLUB[key] ?? []));
  return trained.size ? PLAN_DISCIPLINES.filter((one) => trained.has(one)) : [...PLAN_DISCIPLINES];
}
