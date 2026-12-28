import { sql } from "drizzle-orm";

import { db } from "@/db";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";

import { isCanonicalTeamAccessAvailableCached } from "./canonical-team-access";

export interface WaitingInvitation {
  club: string;
  to: "team" | "family";
}

/**
 * A club that has invited this address and is still waiting. It is only told to its owner, so that whoever comes to join a team or to
 * see her daughter is not asked for the name of her club. It accepts nothing: that takes the link she was sent. `email` is confirmed.
 */
export async function waitingInvitation(email: string): Promise<WaitingInvitation | null> {
  const [team, family] = await Promise.all([isCanonicalTeamAccessAvailableCached(), isFamilyAccessAvailableForPage()]);
  const address = email.trim().toLowerCase();
  const asked = [
    team ? sql`select organization_id, 'team' as "to", created_at from zaltyko.organization_member_invitations
      where normalized_email = ${address} and status = 'pending' and expires_at > now()` : null,
    family ? sql`select organization_id, 'family' as "to", created_at from zaltyko.guardian_access_invitations
      where normalized_email = ${address} and status = 'pending' and expires_at > now()` : null,
  ].filter((one) => one !== null);
  if (!asked.length) return null;
  const result = await db.execute(sql`
    select club.name as club, invitation."to" from (${sql.join(asked, sql` union all `)}) as invitation
    join zaltyko.organizations as club on club.id = invitation.organization_id
    order by invitation.created_at desc limit 1
  `);
  return (result.rows[0] as unknown as WaitingInvitation | undefined) ?? null;
}
