import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { logger } from "@/lib/logger";
import { isSeasonOffered } from "@/modules/group-season/application/season-service";
import { sportOfWho, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { lockCommand } from "@/modules/shared/infrastructure/transactional-records";

import { isClubRulesEnabled } from "../config";
import { courseOfCountry, SPANISH_COURSE, type Course } from "../domain/course";
import { clubRulesSchema, NO_RULES, sportWords, type ClubRules, type ClubRulesView, type ClubSport } from "../domain/rules";
import { agesOf, trialGroup, trialSettings, type TrialGroup } from "../domain/trials";

type Executor = Pick<TransactionClient, "execute">;

/**
 * The rules live in the audit log, one line for each change, and the last one is the one that counts: who changed what is kept, and it
 * needs no table. ponytail: the day something has to be looked up by its rules across clubs, give them a table.
 */
const CHANGED = "club_rules.changed";
const TARGET = "club_rules";

async function readLast(executor: Executor, organizationId: string): Promise<{ seen: string | null; rules: ClubRules }> {
  const { rows } = await executor.execute(sql`
    select id::text as id, metadata from zaltyko.audit_log
    where organization_id = ${organizationId}::uuid and target_type = ${TARGET} and action = ${CHANGED}
    order by created_at desc, id desc limit 1
  `);
  const last = rows[0] as { id: string; metadata: unknown } | undefined;
  if (!last) return { seen: null, rules: NO_RULES };
  const read = clubRulesSchema.safeParse(last.metadata);
  // Written by another version: what Zaltyko proposes, never half of what she said.
  if (!read.success) logger.warn("club_rules.unreadable", { organizationId });
  return { seen: last.id, rules: read.success ? read.data : NO_RULES };
}

/** What the weekly advice needs. With the switch off, the course of Spain in Spain and Mexico and no other, as before. */
export async function readRulesFor(organizationId: string, country: string): Promise<{ course: Course | null; off: ClubRules["off"]; sports: ReadonlyMap<string, ClubSport> }> {
  if (!isClubRulesEnabled()) return { course: country === "ES" || country === "MX" ? SPANISH_COURSE : null, off: [], sports: new Map() };
  const [{ rules }, groups] = await Promise.all([readLast(db, organizationId), readGroups(organizationId)]);
  return {
    course: rules.course ?? courseOfCountry(country),
    off: rules.off,
    sports: new Map(groups.flatMap(({ id, known }) => { const sport = rules.sports[id] ?? known; return sport ? [[id, sport] as const] : []; })),
  };
}

/** The groups of a club for whoever wants to try a class, and how the club wants its trials. */
export async function readTrialRules(organizationId: string): Promise<ReturnType<typeof trialSettings> & { groups: TrialGroup[] }> {
  const [{ rules }, groups] = await Promise.all([readLast(db, organizationId), readGroups(organizationId)]);
  return { ...trialSettings(rules.trials), groups: groups.map(({ known, ...group }) => trialGroup({ ...group, sport: rules.sports[group.id] ?? known }, rules.trials)) };
}

/** For the enrolment, which every club can charge: without a course of its own or of its country, the one it has always had. */
export async function readCourse(executor: Executor, organizationId: string): Promise<Course> {
  if (!isClubRulesEnabled()) return SPANISH_COURSE;
  const { rules } = await readLast(executor, organizationId);
  if (rules.course) return rules.course;
  return courseOfCountry((await clubOf(executor, organizationId)).country) ?? SPANISH_COURSE;
}
async function clubOf(executor: Executor, organizationId: string): Promise<{ country: string; currency: string }> {
  const { rows } = await executor.execute(sql`select country_code as country, default_currency as currency from zaltyko.organizations where id = ${organizationId}::uuid`);
  return (rows[0] as { country: string; currency: string } | undefined) ?? { country: "", currency: "EUR" };
}

/** The seasons of who does not compete. */
const LEARNS = new Set(["peques", "iniciacion"]);
/** Without a season that says it, its name does. */
const COMPETES = /compet|conjunto|\b(base|nivel)\s*\d|v[ií]a\s+ol|federad|absolut/i;
const OF_PROFILE: Readonly<Record<string, ClubSport>> = { artistic_female: "gaf", artistic_male: "gam", rhythmic: "gr" };
/** Each group with the sport that its season or its discipline says. «Artística» alone may be either of the two, and it is not guessed. */
async function readGroups(organizationId: string): Promise<ClubRulesView["groups"]> {
  const seasons = await isSeasonOffered();
  const { rows } = await db.execute(sql`
    select academy_group.id::text as id, academy_group.name, profile.discipline_key as discipline,
      extract(year from current_timestamp at time zone site.timezone)::int as year,
      coalesce((select array_agg(extract(year from person.date_of_birth)::int) from zaltyko.group_memberships as member
        join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
        join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
        where member.organization_id = academy_group.organization_id and member.group_id = academy_group.id
          and member.status in ('pending', 'active', 'paused') and person.date_of_birth is not null), '{}') as births,
      ${seasons
        ? sql`(select season.answers->>'who' from zaltyko.group_seasons as season
            where season.organization_id = academy_group.organization_id and season.group_id = academy_group.id)`
        : sql`null::text`} as who
    from zaltyko.groups as academy_group
    join zaltyko.locations as site on site.organization_id = academy_group.organization_id and site.id = academy_group.location_id
    left join zaltyko.programs as program on program.organization_id = academy_group.organization_id and program.id = academy_group.program_id
    left join zaltyko.organization_sports as sport on sport.organization_id = program.organization_id and sport.id = program.organization_sport_id
    left join zaltyko.sport_profiles as profile on profile.id = sport.sport_profile_id
    where academy_group.organization_id = ${organizationId}::uuid and academy_group.status = 'active'
    order by lower(academy_group.name), academy_group.id limit 300
  `);
  return (rows as Array<{ id: string; name: string; discipline: string | null; who: string | null; year: number; births: number[] }>).map(({ id, name, discipline, who, year, births }) => ({
    id, name, ages: agesOf(births, year), competes: (who !== null && !LEARNS.has(who)) || COMPETES.test(name),
    known: OF_PROFILE[discipline ?? ""] ?? (discipline === "artistic" && who && !LEARNS.has(who) ? sportOfWho(who as MacroAnswers["who"]) : null),
  }));
}

export async function getClubRules(organizationId: string): Promise<ClubRulesView> {
  const [{ seen, rules }, groups, { country, currency }] = await Promise.all([readLast(db, organizationId), readGroups(organizationId), clubOf(db, organizationId)]);
  const here = new Set(groups.map(({ id }) => id));
  return { seen, rules: { ...rules, sports: Object.fromEntries(Object.entries(rules.sports).filter(([id]) => here.has(id))) }, proposed: courseOfCountry(country), groups, currency, words: sportWords(country) };
}

export const saveClubRulesSchema = z.object({ organizationId: z.guid(), seen: z.guid().nullable(), rules: clubRulesSchema }).strict();

const inOrder = (all: object) => Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1));
const sorted = ({ course, off, sports, trials }: ClubRules) => JSON.stringify([course && [course.start, course.end, course.ask], [...off].sort(), inOrder(sports), inOrder({ ...trials, groups: inOrder(trials?.groups ?? {}), bring: inOrder(trials?.bring ?? {}) })]);

/** The caller has checked who it is and that she runs this club. */
export async function saveClubRules(userId: string, { organizationId, seen, rules }: z.output<typeof saveClubRulesSchema>): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, TARGET);
    const last = await readLast(tx, organizationId);
    // The same sent twice, because the first answer got lost, is one.
    if (last.seen && sorted(last.rules) === sorted(rules)) return;
    if (last.seen !== (seen?.toLowerCase() ?? null)) throw new OperationalError("VERSION_CONFLICT", "Alguien del club ha cambiado esto mientras lo mirabas. Recarga la página y vuelve a hacerlo.", 409);
    const ids = [...new Set([...Object.keys(rules.sports), ...Object.keys(rules.trials?.groups ?? {})].map((id) => id.toLowerCase()))];
    if (ids.length) {
      const { rows } = await tx.execute(sql`
        select count(*)::int as n from zaltyko.groups where organization_id = ${organizationId}::uuid and id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
      `);
      if (Number(rows[0]?.n) !== ids.length) throw new OperationalError("INVALID_RELATION", "Uno de esos grupos ya no está en el club. Recarga la página.", 422);
    }
    // `clock_timestamp`: the time of the line is the one at which it is its turn, not the one at which it began to wait.
    await tx.execute(sql`
      insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type, metadata, created_at)
      values (${organizationId}::uuid, ${userId}::uuid, ${CHANGED}, ${TARGET}, ${JSON.stringify(rules)}::jsonb, clock_timestamp())
    `);
  });
}
