import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { DatabaseClient, TransactionClient } from "@/lib/db-transactions";
import { notSuspended } from "@/lib/authz/not-suspended";
import { logger } from "@/lib/logger";
import { isGroupSeasonEnabled } from "@/modules/group-season/config";
import { competes, firstAnswers, readAnswers, SEASON_RULES, seasonAnswersSchema, type SeasonAnswers, type SeasonDraft } from "@/modules/group-season/domain/answers";
import { sportOfWho, writtenOf, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import type { WrittenList } from "@/modules/group-season/domain/macro/own";
import type { Sport } from "@/modules/group-season/domain/macro/programme";
import { assertOrganizationOperationalWritable } from "@/modules/saas-billing/application/organization-usage";
import { SESSION_PLAN_ROLES } from "@/modules/session-plans/domain/session-plan";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import { appendAuditEntry, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

/**
 * The season of each group: one row with the answers of whoever coaches it. Whoever can write the plan of a class at that
 * site can read and change it: the direction and the coaches of the site. No gymnast is in it.
 *
 * The table comes from a candidate that needs Elvis's authorization
 * (docs/deployment/candidates/20261227160000_group_seasons_candidate.sql). Without it, or with the switch off, nothing is
 * offered and saving answers 503.
 */
export const SEASON_COLUMNS = [
  "answers",
  "created_at",
  "group_id",
  "organization_id",
  "revision",
  "rules",
  "updated_at",
  "updated_by_member_id",
] as const;

let installed = false;

/** The table exactly as reviewed: its columns, forced RLS and no access for clients. Once there, it stays. */
export async function isSeasonInstalled(client: DatabaseClient = db): Promise<boolean> {
  if (installed) return true;
  const result = await client.execute(sql`
    select case when to_regclass('zaltyko.group_seasons') is null then false else
      (select array_agg(column_name::text order by column_name::text collate "C") from information_schema.columns
        where table_schema = 'zaltyko' and table_name = 'group_seasons')
        = ${sql.raw(`array[${SEASON_COLUMNS.map((column) => `'${column}'`).join(",")}]::text[]`)}
      and (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('zaltyko.group_seasons'))
      and not exists (
        select 1 from pg_roles where rolname in ('anon', 'authenticated')
          and has_table_privilege(oid, to_regclass('zaltyko.group_seasons'), 'SELECT,INSERT,UPDATE,DELETE'))
    end as available
  `);
  installed = (result.rows[0] as { available?: unknown } | undefined)?.available === true;
  return installed;
}

/** For the pages: whatever goes wrong while looking, the season is not offered and the rest of the page opens. */
export async function isSeasonOffered(): Promise<boolean> {
  if (!isGroupSeasonEnabled()) return false;
  try {
    return await isSeasonInstalled();
  } catch (error) {
    logger.error("group_season.check_failed", error instanceof Error ? new Error(error.name) : undefined);
    return false;
  }
}

const unavailable = () =>
  new OperationalError("FEATURE_NOT_AVAILABLE", "La temporada de los grupos todavía no está activada en este club.", 503);
/** Another club, another site, an archived group and one that never was all look the same. */
const notFound = () => new OperationalError("NOT_FOUND", "Grupo no encontrado", 404);
const stale = () =>
  new OperationalError("VERSION_CONFLICT", "Alguien ha cambiado la temporada de este grupo mientras la mirabas. Vuelve a cargar la página para ver cómo ha quedado.", 409);

const scopeShape = { organizationId: z.guid(), locationId: z.guid() };
export const seasonQuerySchema = z.object(scopeShape).strict();
export const saveSeasonSchema = z
  .object({ ...scopeShape, expectedRevision: z.number().int().min(1).nullable(), answers: seasonAnswersSchema })
  .strict();
export const removeSeasonSchema = z.object({ ...scopeShape, expectedRevision: z.number().int().min(1) }).strict();

type Scope = { organizationId: string; locationId: string };
type Actor = { actor: OperationalActor; groupId: string };

async function authorize(tx: TransactionClient, { actor, groupId, organizationId, locationId }: Scope & Actor) {
  if (!isGroupSeasonEnabled() || !(await isSeasonInstalled(tx))) throw unavailable();
  const member = await assertOperationalAccess(tx, { organizationId, locationId, actor, allowedRoles: SESSION_PLAN_ROLES });
  const found = await tx.execute(sql`
    select academy_group.id::text as id, academy_group.name, location.timezone, academy.country_code as country,
      profile.discipline_key as discipline
    from zaltyko.groups academy_group
    join zaltyko.organizations academy on academy.id = academy_group.organization_id
    join zaltyko.locations location
      on location.organization_id = academy_group.organization_id and location.id = academy_group.location_id and location.is_active
    left join zaltyko.programs program
      on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
    left join zaltyko.organization_sports sport
      on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
    left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
    where academy_group.organization_id = ${organizationId}::uuid and academy_group.id = ${groupId}::uuid
      and academy_group.location_id = ${locationId}::uuid and academy_group.status = 'active'
  `);
  const group = found.rows[0] as { id: string; name: string; timezone: string | null; country: string | null; discipline: string | null } | undefined;
  if (!group) throw notFound();
  const sports = SPORTS_OF[group.discipline ?? "artistic"];
  if (!sports) throw notFound();
  return { member, group, sports };
}
/** What the groups of each discipline can prepare. An artistic group that has not said which one may be of either. */
const SPORTS_OF: Readonly<Record<string, readonly Sport[]>> = {
  artistic: ["gaf", "gam"],
  artistic_female: ["gaf"],
  artistic_male: ["gam"],
  rhythmic: ["gr"],
};
const WITH_SEASON = sql.raw(`(${Object.keys(SPORTS_OF).map((one) => `'${one}'`).join(", ")})`);
/** The library of who does not compete is of women's artistic. */
const sportOfAnswers = (answers: SeasonAnswers): Sport => (competes(answers) ? sportOfWho(answers.who) : "gaf");

type Row = { answers: unknown; rules: number; revision: number };
async function readRow(client: DatabaseClient, organizationId: string, groupId: string, lock = false): Promise<Row | null> {
  const result = await client.execute(sql`
    select answers, rules, revision from zaltyko.group_seasons
    where organization_id = ${organizationId}::uuid and group_id = ${groupId}::uuid ${lock ? sql`for update` : sql``}
  `);
  return (result.rows[0] as Row | undefined) ?? null;
}
const answersOf = (row: Row | null) => (row?.rules === SEASON_RULES ? readAnswers(row.answers) : null);

export interface GroupSeasonView {
  group: { id: string; name: string };
  /** Today at their site. */
  today: string;
  /** What is saved. `answers` is null when it is no longer understood: it is prepared again. */
  saved: { answers: SeasonAnswers | null; revision: number } | null;
  /** What the club already knows of the group, to start with. */
  known: { days: number[]; minutes: number | null; girls: number; youngest: number | null; country: string | null; sports: readonly Sport[] };
  /** The next classes of the group, to open their plan. */
  sessions: Array<{ id: string; date: string }>;
  /** The levels that other groups of the site have already compared with their own rules, the last one first. */
  written: WrittenList[];
}

/** Everything that the screen of the season needs. */
export async function getGroupSeason({ actor, groupId, query }: Actor & { query: Scope }): Promise<GroupSeasonView> {
  const { organizationId, locationId } = query;
  return db.transaction(async (tx) => {
    const { group, sports } = await authorize(tx, { actor, groupId, organizationId, locationId });
    const timezone = group.timezone ?? "Europe/Madrid";
    const row = await readRow(tx, organizationId, groupId);
    // The age of the youngest and nothing else: no date of birth leaves the database.
    const facts = await tx.execute(sql`
      with classes as (
        select template.id from zaltyko.class_template_groups link
        join zaltyko.class_templates template
          on template.organization_id = link.organization_id and template.id = link.class_template_id and template.status = 'active'
        where link.organization_id = ${organizationId}::uuid and link.group_id = ${groupId}::uuid
      ), hours as (
        select iso_weekday, extract(epoch from (ends_at_local - starts_at_local)) / 60 as minutes
        from zaltyko.class_template_weekdays
        where organization_id = ${organizationId}::uuid and class_template_id in (select id from classes)
      )
      select (now() at time zone ${timezone})::date::text as today,
        (select coalesce(json_agg(distinct iso_weekday order by iso_weekday), '[]'::json) from hours) as days,
        (select round(percentile_disc(0.5) within group (order by minutes))::int from hours) as minutes,
        (select count(distinct membership.athlete_id)::int from zaltyko.group_memberships membership
          join zaltyko.athletes athlete
            on athlete.organization_id = membership.organization_id and athlete.id = membership.athlete_id and athlete.is_active
          where membership.organization_id = ${organizationId}::uuid and membership.group_id = ${groupId}::uuid
            and membership.starts_on <= current_date and (membership.ends_on is null or membership.ends_on >= current_date)) as girls,
        (select min(extract(year from age(person.date_of_birth)))::int from zaltyko.group_memberships membership
          join zaltyko.athletes athlete
            on athlete.organization_id = membership.organization_id and athlete.id = membership.athlete_id and athlete.is_active
          join zaltyko.people person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
          where membership.organization_id = ${organizationId}::uuid and membership.group_id = ${groupId}::uuid
            and membership.starts_on <= current_date and (membership.ends_on is null or membership.ends_on >= current_date)) as youngest,
        (select coalesce(json_agg(json_build_object('id', next.id, 'date', next.date) order by next.date, next.id), '[]'::json) from (
          select distinct on (local.date) local.id, local.date::text as date from (
            select session.id::text as id, session.starts_at, (session.starts_at at time zone ${timezone})::date as date
            from zaltyko.sessions session
            where session.organization_id = ${organizationId}::uuid and session.location_id = ${locationId}::uuid
              and session.class_template_id in (select id from classes) and session.status <> 'cancelled'
              and session.starts_at >= now() - interval '1 day' and session.starts_at < now() + interval '35 days'
          ) local
          order by local.date, local.starts_at
          limit 60
        ) next) as sessions
    `);
    // Of the same site: whoever is here can already open the season of those groups. It is a list of elements, and nobody is in it.
    const others = await tx.execute(sql`
      select academy_group.name, jsonb_build_object('who', season.answers->'who', 'own', season.answers->'own', 'asks', season.answers->'asks') as answers
      from zaltyko.group_seasons season
      join zaltyko.groups academy_group
        on academy_group.organization_id = season.organization_id and academy_group.id = season.group_id and academy_group.status = 'active'
      where season.organization_id = ${organizationId}::uuid and academy_group.location_id = ${locationId}::uuid
        and season.group_id <> ${groupId}::uuid and season.rules = ${SEASON_RULES} and season.answers->>'who' like 'own-%'
      order by season.updated_at desc, season.group_id
      limit 60
    `);
    const fact = facts.rows[0] as {
      today: string; days: number[]; minutes: number | null; girls: number; youngest: number | null; sessions: Array<{ id: string; date: string }>;
    };
    return {
      group: { id: group.id, name: group.name },
      today: fact.today,
      saved: row ? { answers: answersOf(row), revision: row.revision } : null,
      known: { days: fact.days, minutes: fact.minutes, girls: fact.girls, youngest: fact.youngest, country: group.country, sports },
      sessions: fact.sessions,
      written: (others.rows as Array<{ name: string; answers: unknown }>).flatMap(({ name, answers }) => writtenOf(name, answers) ?? []).filter(({ sport }) => sports.includes(sport)),
    };
  });
}

export async function saveGroupSeason({ actor, groupId, command }: Actor & { command: unknown }): Promise<{ revision: number; replayed: boolean }> {
  const { organizationId, locationId, expectedRevision, answers } = saveSeasonSchema.parse(command);
  return db.transaction(async (tx) => {
    const { member, sports } = await authorize(tx, { actor, groupId, organizationId, locationId });
    if (!sports.includes(sportOfAnswers(answers))) throw new OperationalError("INVALID_RELATION", "Ese nivel no es de la modalidad de este grupo.", 422);
    await lockCommand(tx, organizationId, `group-season:${groupId}`);
    const row = await readRow(tx, organizationId, groupId, true);
    const stored = answersOf(row);
    // The same answers sent again after losing the first response.
    const same = stored !== null && JSON.stringify(sorted(stored)) === JSON.stringify(sorted(answers));
    if (row && same && (expectedRevision === null || row.revision === expectedRevision + 1)) return { revision: row.revision, replayed: true };
    if ((row?.revision ?? null) !== expectedRevision) throw stale();
    await assertOrganizationOperationalWritable(tx, organizationId);
    // A new one starts at the minute it is made: a page left open with the one that was removed can never overwrite it.
    const revision = row ? row.revision + 1 : Math.floor(Date.now() / 60_000);
    await tx.execute(sql`
      insert into zaltyko.group_seasons (organization_id, group_id, answers, rules, revision, updated_by_member_id)
      values (${organizationId}::uuid, ${groupId}::uuid, ${JSON.stringify(answers)}::jsonb, ${SEASON_RULES}, ${revision}, ${member.id}::uuid)
      on conflict (organization_id, group_id) do update
        set answers = excluded.answers, rules = excluded.rules, revision = excluded.revision,
          updated_by_member_id = excluded.updated_by_member_id, updated_at = now()
    `);
    await audit(tx, { organizationId, locationId, actor, groupId, action: row ? "group_season.updated" : "group_season.created", revision, who: answers.who });
    return { revision, replayed: false };
  });
}

export async function removeGroupSeason({ actor, groupId, command }: Actor & { command: unknown }): Promise<void> {
  const { organizationId, locationId, expectedRevision } = removeSeasonSchema.parse(command);
  await db.transaction(async (tx) => {
    await authorize(tx, { actor, groupId, organizationId, locationId });
    await lockCommand(tx, organizationId, `group-season:${groupId}`);
    const row = await readRow(tx, organizationId, groupId, true);
    // Already gone: what she asked for is done.
    if (!row) return;
    if (row.revision !== expectedRevision) throw stale();
    await assertOrganizationOperationalWritable(tx, organizationId);
    await tx.execute(sql`delete from zaltyko.group_seasons where organization_id = ${organizationId}::uuid and group_id = ${groupId}::uuid`);
    await audit(tx, { organizationId, locationId, actor, groupId, action: "group_season.removed", revision: row.revision });
  });
}

/** The keys in one order, to compare what is stored with what arrives. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).sort(([one], [other]) => (one < other ? -1 : 1)).map(([key, inside]) => [key, sorted(inside)]));
}

const audit = (
  tx: TransactionClient,
  input: Scope & Actor & { action: string; revision: number; who?: string }
) =>
  appendAuditEntry(tx, {
    organizationId: input.organizationId,
    locationId: input.locationId,
    actorUserId: input.actor.userId,
    action: input.action,
    targetType: "group_season",
    targetId: input.groupId,
    // A season can be removed and prepared again in the same minute: its revisions repeat, and this does not.
    idempotencyKey: `group-season:${input.groupId}:${randomUUID()}`,
    after: { revision: input.revision, ...(input.who ? { level: input.who } : {}) },
  });

/**
 * For the plan of a class that this person may already see: the group whose season says what that day is for. With several
 * groups in the class, the first one that has a season. Null when there is nothing to offer.
 */
export async function getSeasonOfClass(input: Scope & { sessionId: string }): Promise<{
  groupId: string;
  groupName: string;
  date: string;
  answers: SeasonAnswers | null;
  /** Where the club is, to call the apparatus as there. */
  country: string | null;
} | null> {
  if (!(await isSeasonOffered())) return null;
  try {
    const result = await db.execute(sql`
      select academy_group.id::text as "groupId", academy_group.name as "groupName",
        (session.starts_at at time zone coalesce(location.timezone, 'Europe/Madrid'))::date::text as date,
        season.answers, season.rules, season.revision,
        (select academy.country_code from zaltyko.organizations academy where academy.id = session.organization_id) as country
      from zaltyko.sessions session
      join zaltyko.locations location on location.organization_id = session.organization_id and location.id = session.location_id
      join zaltyko.class_template_groups link
        on link.organization_id = session.organization_id and link.class_template_id = session.class_template_id
      join zaltyko.groups academy_group
        on academy_group.organization_id = link.organization_id and academy_group.id = link.group_id
        and academy_group.location_id = session.location_id and academy_group.status = 'active'
      left join zaltyko.programs program
        on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      left join zaltyko.group_seasons season
        on season.organization_id = academy_group.organization_id and season.group_id = academy_group.id
      where session.organization_id = ${input.organizationId}::uuid and session.location_id = ${input.locationId}::uuid
        and session.id = ${input.sessionId}::uuid and coalesce(profile.discipline_key, 'artistic') in ${WITH_SEASON}
      order by (season.group_id is null), academy_group.name, academy_group.id
      limit 1
    `);
    const row = result.rows[0] as ({ groupId: string; groupName: string; date: string; country: string | null } & Partial<Row>) | undefined;
    if (!row) return null;
    const { groupId, groupName, date, country } = row;
    return { groupId, groupName, date, country, answers: row.revision ? answersOf(row as Row) : null };
  } catch (error) {
    logger.error("group_season.read_failed", error instanceof Error ? new Error(error.name) : undefined);
    return null;
  }
}

/** Which groups of the club can have a season, and which have one: for the screen of the club. Null when it is not offered. */
export async function listSeasonGroups(organizationId: string): Promise<Map<string, boolean> | null> {
  if (!(await isSeasonOffered())) return null;
  try {
    const result = await db.execute(sql`
      select academy_group.id::text as id, season.group_id is not null as has
      from zaltyko.groups academy_group
      left join zaltyko.programs program
        on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
      left join zaltyko.organization_sports sport
        on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
      left join zaltyko.sport_profiles profile on profile.id = sport.sport_profile_id
      left join zaltyko.group_seasons season
        on season.organization_id = academy_group.organization_id and season.group_id = academy_group.id
      where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
        and coalesce(profile.discipline_key, 'artistic') in ${WITH_SEASON}
      limit 500
    `);
    return new Map((result.rows as Array<{ id: string; has: boolean }>).map(({ id, has }) => [id, has]));
  } catch (error) {
    logger.error("group_season.list_failed", error instanceof Error ? new Error(error.name) : undefined);
    return null;
  }
}

/**
 * The macrocycles that this person can change, in her clubs and in her sites: the same who as `authorize`, which looks again when she saves.
 * Null when there is none to offer.
 */
export async function listMacrosOf(userId: string, organizationId: string | null): Promise<MacroOfHers[] | null> {
  if (!(await isSeasonOffered())) return null;
  // unbounded-read-ok: the groups of the clubs of one person.
  const result = await db.execute(sql`
    select academy.id::text as "organizationId", academy.name as club, academy_group.location_id::text as "locationId",
      academy_group.id::text as "groupId", academy_group.name as "group", season.answers, season.rules, season.revision
    from zaltyko.organization_members member
    join zaltyko.organizations academy on academy.id = member.organization_id and academy.status in ('trial', 'active')
    join zaltyko.groups academy_group on academy_group.organization_id = academy.id and academy_group.status = 'active'
    join zaltyko.locations location on location.organization_id = academy.id and location.id = academy_group.location_id and location.is_active
    join zaltyko.group_seasons season on season.organization_id = academy.id and season.group_id = academy_group.id
    where member.user_id = ${userId}::uuid and member.status = 'active' and ${notSuspended(sql`member.user_id`)}
      and member.role in (${sql.join(SESSION_PLAN_ROLES.map((role) => sql`${role}`), sql`, `)})
      and (${organizationId}::uuid is null or academy.id = ${organizationId}::uuid)
      and (member.location_scope_mode = 'all' or exists (select 1 from zaltyko.member_location_scopes scope
        where scope.organization_id = member.organization_id and scope.member_id = member.id and scope.location_id = academy_group.location_id))
    order by academy.name, academy_group.name, academy_group.id limit 200
  `);
  return (result.rows as unknown as Array<Omit<MacroOfHers, "answers"> & Row>).flatMap(({ answers, rules, revision, ...one }) => {
    const read = answersOf({ answers, rules, revision });
    return read && competes(read) ? [{ ...one, answers: read }] : [];
  });
}
export interface MacroOfHers {
  organizationId: string;
  club: string;
  locationId: string;
  groupId: string;
  group: string;
  answers: MacroAnswers;
}

/** The answers that the form opens with when there is no season, or when the last one is over. */
export const startingAnswers = ({ today, known, saved, written }: GroupSeasonView): SeasonDraft =>
  firstAnswers({ today, ...known, written, before: saved?.answers && saved.answers.to < today ? saved.answers : null });
