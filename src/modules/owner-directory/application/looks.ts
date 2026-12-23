import { sql } from "drizzle-orm";

import { db } from "@/db";
import { resolveLeotards, type GroupLook, type Leotard } from "@/lib/club-ui/design";

import { leotard } from "./access";

/**
 * The leotard of every group of the academy, and of every class, which is what
 * a club has until it joins its classes to groups. Always the whole academy, in
 * creation order, so that a coach and the owner see the same ones.
 */
export async function getAcademyLooks(organizationId: string): Promise<Map<string, Leotard>> {
  const result = await db.execute(sql`
    select look.id, look.leotard, look.variant from (
      select 0 as kind, academy_group.id::text as id, academy_group.created_at,
        ${leotard(sql.raw("academy_group"))} as leotard, profile.discipline_key as variant
      from zaltyko.groups academy_group
      left join zaltyko.programs program
        on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
      union all
      select 1, ct.id::text, ct.created_at, '{}'::jsonb, profile.discipline_key
      from zaltyko.class_templates ct
      left join zaltyko.programs program
        on program.organization_id = ct.organization_id and program.id = ct.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      where ct.organization_id = ${organizationId}::uuid
    ) look
    order by look.kind, look.created_at, look.id
  `);
  const rows = result.rows as unknown as Array<{
    id: string;
    leotard: { color?: string | null; cut?: string | null };
    variant: string | null;
  }>;
  return resolveLeotards(
    rows.map((row): GroupLook => ({ id: row.id, color: row.leotard.color, cut: row.leotard.cut, variant: row.variant }))
  );
}

/**
 * Groups whose colour and cut the director chose. Null where the columns do
 * not exist yet (mentessaas/Zaltyko#453): there every leotard is a proposal and
 * none can be chosen.
 */
export async function readStoredLeotards(organizationId: string): Promise<Set<string> | null> {
  const columns = await db.execute(sql`
    select count(*)::int as found from information_schema.columns
    where table_schema = 'zaltyko' and table_name = 'groups' and column_name in ('color', 'leotard_cut')
  `);
  if ((columns.rows[0] as { found: number }).found !== 2) return null;
  const chosen = await db.execute(sql`
    select academy_group.id::text as id from zaltyko.groups as academy_group
    where academy_group.organization_id = ${organizationId}::uuid
      and to_jsonb(academy_group)->>'color' is not null and to_jsonb(academy_group)->>'leotard_cut' is not null
  `);
  return new Set((chosen.rows as Array<{ id: string }>).map(({ id }) => id));
}
