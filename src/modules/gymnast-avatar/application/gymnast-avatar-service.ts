import { sql } from "drizzle-orm";

import { db } from "@/db";
import { type GymnastLook, readLook } from "@/lib/gymnast-avatar/look";
import { logger } from "@/lib/logger";
import { familyCanViewAthlete } from "@/modules/family-portal/application/family-portal-sql";
import { type FamilyAvatar, isGymnastAvatarFlagOn } from "@/modules/gymnast-avatar/domain/gymnast-avatar";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/**
 * The 3D gymnast of each girl, in the account of her family. She belongs to
 * them: only who may see that gymnast today can make or change her, and the club
 * sees her while the parent who allowed it wants and still has access. What she
 * looks like is never logged.
 *
 * The table comes from a candidate that needs Elvis's authorization
 * (docs/deployment/candidates/20261224150000_athlete_avatars_candidate.sql).
 */
export const AVATAR_COLUMNS = [
  "athlete_id",
  "bow",
  "created_at",
  "glasses",
  "hair",
  "hair_color",
  "organization_id",
  "saved_by_user_id",
  "shown_to_club_at",
  "shown_to_club_by_user_id",
  "skin",
  "updated_at",
] as const;

let installed = false;

/** The table exactly as reviewed: its columns, forced RLS and no access for clients. Once there, it stays. */
async function isInstalled(): Promise<boolean> {
  if (installed) return true;
  const result = await db.execute(sql`
    select case when to_regclass('zaltyko.athlete_avatars') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = 'athlete_avatars')
        = ${sql.raw(`array[${AVATAR_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`)}
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('zaltyko.athlete_avatars'))
      and not exists (
        select 1 from pg_roles where rolname in ('anon', 'authenticated')
          and has_table_privilege(oid, to_regclass('zaltyko.athlete_avatars'), 'SELECT,INSERT,UPDATE,DELETE'))
    end as available
  `);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  return installed;
}

const unavailable = () =>
  new OperationalError("FEATURE_NOT_AVAILABLE", "La gimnasta de cada niña todavía no está activada.", 503);
/** Foreign, unknown and unlinked gymnasts all look the same. */
const notFound = () => new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404);

type Row = { hair: string; hairColor: string; skin: string; glasses: string; bow: string; shown: boolean };
const LOOK = sql.raw(`avatar.hair, avatar.hair_color as "hairColor", avatar.skin, avatar.glasses, avatar.bow`);
/** Whoever let the club see her can still see her today: not archived, and with the access that the club gave. */
const shownToClub = (now: Date) =>
  familyCanViewAthlete({
    userId: sql`avatar.shown_to_club_by_user_id`,
    now,
    organizationRef: sql`avatar.organization_id`,
    athleteRef: sql`avatar.athlete_id`,
  });

/** For a screen that already knows that this account may see her. Null when there is nothing to offer. */
export async function getFamilyAvatar(input: { userId: string; athleteId: string; now?: Date }): Promise<FamilyAvatar | null> {
  if (!isGymnastAvatarFlagOn()) return null;
  const now = input.now ?? new Date();
  try {
    if (!(await isInstalled())) return null;
    const result = await db.execute(sql`
      select ${LOOK}, ${shownToClub(now)} as shown from zaltyko.athlete_avatars as avatar
      where avatar.athlete_id = ${input.athleteId}::uuid
        and ${familyCanViewAthlete({
          userId: input.userId,
          now,
          organizationRef: sql`avatar.organization_id`,
          athleteRef: sql`avatar.athlete_id`,
        })}
    `);
    const row = result.rows[0] as Row | undefined;
    return { look: readLook(row), shownToClub: row?.shown ?? false };
  } catch (error) {
    // Her screen is worth more than her drawing.
    logger.error("gymnast_avatar.family_read_failed", error);
    return null;
  }
}

/** For the record of the club, whose reader already checked that this member may see her. */
export async function getClubAvatar(input: {
  organizationId: string;
  athleteId: string;
  now?: Date;
}): Promise<GymnastLook | null> {
  if (!isGymnastAvatarFlagOn()) return null;
  try {
    if (!(await isInstalled())) return null;
    const result = await db.execute(sql`
      select ${LOOK} from zaltyko.athlete_avatars as avatar
      where avatar.organization_id = ${input.organizationId}::uuid and avatar.athlete_id = ${input.athleteId}::uuid
        and ${shownToClub(input.now ?? new Date())}
    `);
    return readLook(result.rows[0]);
  } catch (error) {
    logger.error("gymnast_avatar.club_read_failed", error);
    return null;
  }
}

export async function saveFamilyAvatar(input: {
  userId: string;
  athleteId: string;
  look: GymnastLook;
  /** Without it, what a parent decided before stays. */
  showToClub?: boolean;
  now?: Date;
}): Promise<void> {
  if (!isGymnastAvatarFlagOn() || !(await isInstalled())) throw unavailable();
  const { look, showToClub } = input;
  // The permission is read in the same statement that writes.
  const saved = await db.execute(sql`
    insert into zaltyko.athlete_avatars as avatar
      (organization_id, athlete_id, hair, hair_color, skin, glasses, bow, saved_by_user_id,
       shown_to_club_at, shown_to_club_by_user_id)
    select athlete.organization_id, athlete.id, ${look.hair}, ${look.hairColor}, ${look.skin}, ${look.glasses}, ${look.bow},
      ${input.userId}::uuid, ${showToClub ? sql`now(), ${input.userId}::uuid` : sql`null::timestamptz, null::uuid`}
    from zaltyko.athletes as athlete
    where athlete.id = ${input.athleteId}::uuid
      and ${familyCanViewAthlete({
        userId: input.userId,
        now: input.now ?? new Date(),
        organizationRef: sql`athlete.organization_id`,
        athleteRef: sql`athlete.id`,
      })}
    on conflict (organization_id, athlete_id) do update set
      hair = excluded.hair, hair_color = excluded.hair_color, skin = excluded.skin, glasses = excluded.glasses,
      bow = excluded.bow, saved_by_user_id = excluded.saved_by_user_id, updated_at = now()
      ${
        showToClub === undefined
          ? sql``
          : sql`, shown_to_club_at = excluded.shown_to_club_at, shown_to_club_by_user_id = excluded.shown_to_club_by_user_id`
      }
    returning avatar.athlete_id
  `);
  if (!saved.rows.length) throw notFound();
}

/**
 * Works with the switch off too, and for the account that saved her or showed
 * her even when the club has taken its access away.
 */
export async function removeFamilyAvatar(input: { userId: string; athleteId: string; now?: Date }): Promise<void> {
  if (!(await isInstalled())) throw unavailable();
  const result = await db.execute(sql`
    with hers as (
      select athlete.organization_id, athlete.id from zaltyko.athletes as athlete
      where athlete.id = ${input.athleteId}::uuid
        and (${familyCanViewAthlete({
          userId: input.userId,
          now: input.now ?? new Date(),
          organizationRef: sql`athlete.organization_id`,
          athleteRef: sql`athlete.id`,
        })} or exists (
          select 1 from zaltyko.athlete_avatars as own
          where own.organization_id = athlete.organization_id and own.athlete_id = athlete.id
            and ${input.userId}::uuid in (own.saved_by_user_id, own.shown_to_club_by_user_id)))
    ), gone as (
      delete from zaltyko.athlete_avatars as avatar using hers
      where avatar.organization_id = hers.organization_id and avatar.athlete_id = hers.id
      returning avatar.athlete_id
    )
    select id from hers
  `);
  if (!result.rows.length) throw notFound();
}

/**
 * Once a day: she does not outlive the link that made her. When the account that
 * saved her may not see the gymnast any more (she was archived, she left the
 * family, the club took the access away) nobody at home could remove her. An
 * academy that is only suspended keeps them, like the rest of its data.
 */
export async function forgetAvatarsWithoutFamily(now = new Date()): Promise<number> {
  if (!(await isInstalled())) return 0;
  const result = await db.execute(sql`
    delete from zaltyko.athlete_avatars as avatar
    where not ${familyCanViewAthlete({
      userId: sql`avatar.saved_by_user_id`,
      now,
      organizationRef: sql`avatar.organization_id`,
      athleteRef: sql`avatar.athlete_id`,
      evenIfClosed: true,
    })}
    returning avatar.athlete_id
  `);
  return result.rows.length;
}
