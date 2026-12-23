import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import type { Leotard } from "@/lib/club-ui/design";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import {
  beginsWords,
  directoryAccess,
  displayName,
  inSites,
  matchesAll,
  searchableName,
  searchTerms,
  visibleAthlete,
} from "./access";
import { getAcademyLooks } from "./looks";

const PER_TYPE = 6;

export type SearchResult = {
  type: "athlete" | "guardian" | "group" | "class" | "invoice";
  id: string;
  title: string;
  /** Groups of a gymnast, gymnasts of a tutor, or the site. */
  detail: string | null;
  /** Archived gymnast. */
  archived?: boolean;
  /** The gymnast of an adult who has only one: her record is what is looked for. */
  athleteId?: string;
  /** The leotard of her first group, of the group or of the class. */
  look?: Leotard;
};

/**
 * One box for everything: gymnasts, tutors, groups, classes and invoice
 * numbers, up to six of each, first those that begin with what was typed. Whatever the member may not see is not searched,
 * so it cannot be told from something that does not exist.
 */
export async function searchDirectory(scope: OwnerScope, query: string): Promise<SearchResult[]> {
  const access = directoryAccess(scope);
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const org = sql`${access.organizationId}::uuid`;
  const person = sql.raw("person");
  const named = (table: "groups" | "class_templates", type: "group" | "class") => sql`
    select ${type}::text as type, item.id::text as id, item.name as title, location.name as detail, false as archived, null::text as only_athlete_id,
      ${
        type === "group"
          ? sql`item.id::text`
          : sql`coalesce((
              select link.group_id::text from zaltyko.class_template_groups as link
              join zaltyko.groups as joined
                on joined.organization_id = link.organization_id and joined.id = link.group_id and joined.status = 'active'
              where link.organization_id = item.organization_id and link.class_template_id = item.id
              order by joined.name, joined.id limit 1
            ), item.id::text)`
      } as look_id
    from ${sql.raw(`zaltyko.${table}`)} as item
    join zaltyko.locations as location
      on location.organization_id = item.organization_id and location.id = item.location_id
    where item.organization_id = ${org} and item.status = 'active'
      and ${inSites(access, sql`item.location_id`)} and ${matchesAll(sql`item.name`, terms)}
    order by ${beginsWords(sql`item.name`, terms)} desc, lower(item.name), item.id limit ${PER_TYPE}`;

  const sources: SQL[] = [
    sql`
      select 'athlete'::text as type, athlete.id::text as id, ${displayName(person)} as title,
        (
          select string_agg(academy_group.name, ', ' order by academy_group.name)
          from zaltyko.group_memberships as member
          join zaltyko.groups as academy_group
            on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
          where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id
            and member.status in ('pending', 'active', 'paused')
            and ${inSites(access, sql`academy_group.location_id`)}
        ) as detail,
        not athlete.is_active as archived, null::text as only_athlete_id,
        (
          select member.group_id::text from zaltyko.group_memberships as member
          join zaltyko.groups as academy_group
            on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
          where member.organization_id = athlete.organization_id and member.athlete_id = athlete.id
            and member.status in ('pending', 'active', 'paused')
            and ${inSites(access, sql`academy_group.location_id`)}
          order by academy_group.name, academy_group.id limit 1
        ) as look_id
      from zaltyko.athletes as athlete
      join zaltyko.people as person
        on person.organization_id = athlete.organization_id and person.id = athlete.person_id
      where athlete.organization_id = ${org} and ${visibleAthlete(access, false)}
        and ${matchesAll(searchableName(person), terms)}
      order by athlete.is_active desc, ${beginsWords(searchableName(person), terms)} desc, lower(person.family_name), lower(person.given_name), athlete.id
      limit ${PER_TYPE}`,
    named("groups", "group"),
    named("class_templates", "class"),
  ];
  if (access.canSeeFamily) {
    // Also by email, or by at least four digits of the phone.
    const digits = query.replace(/\D/gu, "");
    const contact = query.includes("@") ? terms.join("") : digits.length >= 4 ? digits : null;
    const byContact = contact
      ? sql`or exists (
          select 1 from zaltyko.guardian_contacts as contact
          where contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id
            and contact.normalized_value like ${`%${contact.replace(/[\\%_]/gu, "\\$&")}%`}
        )`
      : sql``;
    sources.push(sql`
      select 'guardian'::text as type, guardian.id::text as id, ${displayName(person)} as title,
        (
          select string_agg(distinct ${displayName(sql.raw("child"))}, ', ')
          from zaltyko.family_guardians as link
          join zaltyko.family_members as member
            on member.organization_id = link.organization_id and member.family_id = link.family_id
           and (member.ends_on is null or member.ends_on >= current_date)
          join zaltyko.athletes as athlete
            on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id
          join zaltyko.people as child
            on child.organization_id = athlete.organization_id and child.id = athlete.person_id
          where link.organization_id = guardian.organization_id and link.guardian_id = guardian.id and link.is_active
        ) as detail,
        false as archived,
        (
          select case when count(distinct member.athlete_id) = 1 then min(member.athlete_id::text) end
          from zaltyko.family_guardians as link
          join zaltyko.family_members as member
            on member.organization_id = link.organization_id and member.family_id = link.family_id
           and (member.ends_on is null or member.ends_on >= current_date)
          where link.organization_id = guardian.organization_id and link.guardian_id = guardian.id and link.is_active
        ) as only_athlete_id,
        null::text as look_id
      from zaltyko.guardians as guardian
      join zaltyko.people as person
        on person.organization_id = guardian.organization_id and person.id = guardian.person_id
      where guardian.organization_id = ${org} and guardian.is_active
        and (${matchesAll(searchableName(person), terms)} ${byContact})
      order by ${beginsWords(searchableName(person), terms)} desc, lower(person.family_name), lower(person.given_name), guardian.id
      limit ${PER_TYPE}`);
  }
  if (access.canSeeMoney) {
    sources.push(sql`
      select 'invoice'::text as type, invoice.id::text as id, invoice.reference as title, null::text as detail, false as archived, null::text as only_athlete_id, null::text as look_id
      from zaltyko.invoices as invoice
      where invoice.organization_id = ${org} and invoice.status <> 'draft'
        and ${inSites(access, sql`invoice.location_id`)} and ${matchesAll(sql`invoice.reference`, terms)}
      order by invoice.created_at desc, invoice.id limit ${PER_TYPE}`);
  }

  const [result, looks] = await Promise.all([
    db.execute(
      sql.join(
        sources.map((source) => sql`(${source})`),
        sql` union all `
      )
    ),
    getAcademyLooks(access.organizationId),
  ]);
  type Row = SearchResult & { archived: boolean; look_id: string | null; only_athlete_id: string | null };
  return (result.rows as unknown as Row[]).map(({ archived, look_id: lookId, only_athlete_id: athleteId, ...item }) => {
    const look = lookId ? looks.get(lookId) : undefined;
    return {
      ...item,
      ...(archived ? { archived } : {}),
      ...(athleteId ? { athleteId } : {}),
      ...(look ? { look } : {}),
    };
  });
}
