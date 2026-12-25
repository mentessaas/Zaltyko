import { sql } from "drizzle-orm";

import { db } from "@/db";

import type { PersonName } from "../domain/minimise";

/**
 * Everybody the academy has written down: gymnasts, families, team, whoever asked
 * for a trial and whoever is invited. Read to hide them, never to send them. If it
 * cannot be read, it fails and nothing is sent.
 */
export async function peopleOf(organizationId: string): Promise<PersonName[]> {
  const id = sql`${organizationId}::uuid`;
  // These two come with their own candidates, so a database can be without them.
  const there = (
    await db.execute(sql`select to_regclass('zaltyko.admission_requests') is not null as trials,
      to_regclass('zaltyko.organization_member_invitations') is not null as invitations`)
  ).rows[0] as { trials: boolean; invitations: boolean };
  const sources = [
    sql`select given_name as given, family_name as family, preferred_name as preferred from zaltyko.people where organization_id = ${id}`,
    // Who opened the academy has no record of her own. A whole name can be either.
    sql`select u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'full_name', null
      from zaltyko.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = ${id} and u.raw_user_meta_data->>'full_name' is not null`,
    ...(there.trials ? [sql`select contact_name || ' ' || athlete_given_name, contact_name, null from zaltyko.admission_requests where organization_id = ${id} and anonymized_at is null`] : []),
    ...(there.invitations
      ? [sql`select invitee_given_name, invitee_family_name, null from zaltyko.organization_member_invitations where organization_id = ${id} and invitee_given_name is not null`]
      : []),
  ];
  const result = await db.execute(sql.join(sources, sql` union all `));
  return result.rows as PersonName[];
}
