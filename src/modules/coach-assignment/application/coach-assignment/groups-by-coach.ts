import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";

import { isCoachAssignmentAvailableForPage } from "./storage";

/**
 * The groups each person of the team trains, by the classes they are named in.
 * Empty while naming coaches is not available. The caller passes the sites of
 * a management scope it already resolved.
 */
export async function getGroupsByCoach(input: {
  organizationId: string;
  locationIds: readonly string[];
}): Promise<Map<string, string[]>> {
  if (!(await isCoachAssignmentAvailableForPage(db))) return new Map();
  const result = await db.execute(sql`
    select named.staff_profile_id::text as id, jsonb_agg(distinct academy_group.id) as groups
    from zaltyko.class_template_staff as named
    join zaltyko.class_templates as class
      on class.organization_id = named.organization_id and class.id = named.class_template_id and class.status = 'active'
     and class.location_id = any(${sqlUuidArray([...input.locationIds])})
    join zaltyko.class_template_groups as link
      on link.organization_id = class.organization_id and link.class_template_id = class.id
    join zaltyko.groups as academy_group
      on academy_group.organization_id = link.organization_id and academy_group.id = link.group_id
     and academy_group.status = 'active'
    where named.organization_id = ${input.organizationId}::uuid
    group by named.staff_profile_id
  `);
  return new Map((result.rows as Array<{ id: string; groups: string[] }>).map((row) => [row.id, row.groups]));
}
