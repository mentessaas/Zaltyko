import { sql } from "drizzle-orm";

import { db } from "@/db";

import type { PersonName } from "../domain/minimise";

/** Everybody the academy has written down: gymnasts, families and team. Read to hide them, never to send them. */
export async function peopleOf(organizationId: string): Promise<PersonName[]> {
  const result = await db.execute(sql`
    select given_name as given, family_name as family, preferred_name as preferred
    from zaltyko.people where organization_id = ${organizationId}::uuid`);
  return result.rows as PersonName[];
}
