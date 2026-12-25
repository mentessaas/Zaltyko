import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import { logger } from "@/lib/logger";
import { areTablesExact, findCoachEntry } from "@/modules/coach-account/application/coach-account";
import {
  isStaffAvatarFlagOn,
  readStaffAvatar,
  type SaveStaffAvatar,
  type StaffAvatar,
} from "@/modules/gymnast-avatar/domain/staff-avatar";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * The 3D drawing of whoever coaches or runs a club. It belongs to the account:
 * every function takes the user of the session and touches only that row. The
 * other people who manage the team of the club see it in its list.
 *
 * The table comes from a candidate that needs Elvis's authorization
 * (docs/deployment/candidates/20261225100000_staff_avatars_candidate.sql).
 */
export const STAFF_AVATAR_TABLES = {
  staff_avatars: ["body", "color", "created_at", "cut", "face", "glasses", "hair", "hair_color", "skin", "updated_at", "user_id"],
} as const;

let installed = false;
/** The table exactly as reviewed. Once there, it stays. */
async function isInstalled(): Promise<boolean> {
  if (!installed) installed = await areTablesExact(db, STAFF_AVATAR_TABLES);
  return installed;
}

let known: { available: boolean; until: number } | null = null;
/** For the menus of everybody: not knowing means that it is not offered. */
export async function isStaffAvatarAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isStaffAvatarFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await isInstalled(), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("staff_avatar.availability_failed", error);
    return false;
  }
}

/** Made when asked for: this file is loaded with every page of the club. */
const columns = () => sql.raw(`avatar.body, avatar.hair, avatar.hair_color as "hairColor", avatar.skin, avatar.glasses, avatar.face, avatar.color, avatar.cut`);

/** Coaches or runs a club that is open, or has a space of their own as a coach. */
async function mayHaveOne(userId: string): Promise<boolean> {
  const result = await db.execute(sql`
    select exists (
      select 1 from zaltyko.organization_members as member
      join zaltyko.organizations as organization on organization.id = member.organization_id
      where member.user_id = ${userId}::uuid and member.status = 'active'
        and member.role in ('owner', 'admin', 'manager', 'coach') and organization.status in ('trial', 'active')
    ) as works
  `);
  if ((result.rows[0] as { works?: unknown } | undefined)?.works === true) return true;
  return (await findCoachEntry(userId)).state === "open";
}

/**
 * Null when there is nothing to offer to this account. Whoever saved one can
 * always come back to it: `stored` says that there is a row, also when this
 * version does not know how to draw it, so that it can be removed.
 */
export async function getMyAvatar(userId: string): Promise<{ saved: StaffAvatar | null; stored: boolean } | null> {
  if (!isStaffAvatarFlagOn()) return null;
  try {
    if (!(await isInstalled())) return null;
    const result = await db.execute(sql`select ${columns()} from zaltyko.staff_avatars as avatar where avatar.user_id = ${userId}::uuid`);
    const [row] = result.rows;
    return row || (await mayHaveOne(userId)) ? { saved: readStaffAvatar(row), stored: Boolean(row) } : null;
  } catch (error) {
    // A profile is worth more than its drawing.
    logger.error("staff_avatar.read_failed", error);
    return null;
  }
}

const unavailable = () => new OperationalError("FEATURE_NOT_AVAILABLE", "Tu avatar no está disponible ahora mismo. Inténtalo más tarde.", 503);

export async function saveMyAvatar(userId: string, { look, color, cut }: SaveStaffAvatar): Promise<void> {
  if (!isStaffAvatarFlagOn() || !(await isInstalled())) throw unavailable();
  if (!(await mayHaveOne(userId))) throw new OperationalError("NOT_FOUND", "Esta página no existe.", 404);
  await db.execute(sql`
    insert into zaltyko.staff_avatars (user_id, body, hair, hair_color, skin, glasses, face, color, cut)
    values (${userId}::uuid, ${look.body}, ${look.hair}, ${look.hairColor}, ${look.skin}, ${look.glasses}, ${look.face}, ${color}, ${cut})
    on conflict (user_id) do update set
      body = excluded.body, hair = excluded.hair, hair_color = excluded.hair_color, skin = excluded.skin, glasses = excluded.glasses,
      face = excluded.face, color = excluded.color, cut = excluded.cut, updated_at = now()
  `);
}

/** Works with the switch off too, and for who does not work in a club any more. */
export async function removeMyAvatar(userId: string): Promise<void> {
  if (!(await isInstalled())) throw unavailable();
  await db.execute(sql`delete from zaltyko.staff_avatars where user_id = ${userId}::uuid`);
}

/**
 * The drawings of the active team of one club, by member. The caller already
 * checked that whoever asks manages that team. Never an account identifier.
 */
export async function getTeamAvatars(organizationId: string): Promise<Map<string, StaffAvatar>> {
  const found = new Map<string, StaffAvatar>();
  if (!isStaffAvatarFlagOn()) return found;
  try {
    if (!(await isInstalled())) return found;
    const statement: SQL = sql`
      select member.id::text as "memberId", ${columns()} from zaltyko.staff_avatars as avatar
      join zaltyko.organization_members as member on member.user_id = avatar.user_id
      where member.organization_id = ${organizationId}::uuid and member.status = 'active'
        and member.role in ('owner', 'admin', 'manager', 'coach')
    `;
    for (const row of (await db.execute(statement)).rows as Array<{ memberId: string }>) {
      const avatar = readStaffAvatar(row);
      if (avatar) found.set(row.memberId, avatar);
    }
  } catch (error) {
    logger.error("staff_avatar.team_read_failed", error);
  }
  return found;
}
