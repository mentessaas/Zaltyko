import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { directoryAccess, displayName, inSites, matchesAll, searchableName, searchTerms, visibleAthlete } from "./access";

const PER_TYPE = 6;

export type SearchResult = {
  type: "athlete" | "guardian" | "group" | "class" | "invoice";
  id: string;
  title: string;
  /** Groups of a gymnast, gymnasts of a tutor, or the site. */
  detail: string | null;
  /** Archived gymnast. */
  archived?: boolean;
};

/**
 * One box for everything: gymnasts, tutors, groups, classes and invoice
 * numbers, up to six of each. Whatever the member may not see is not searched,
 * so it cannot be told from something that does not exist.
 */
export async function searchDirectory(scope: OwnerScope, query: string): Promise<SearchResult[]> {
  const access = directoryAccess(scope);
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const org = sql`${access.organizationId}::uuid`;
  const person = sql.raw("person");
  const named = (table: "groups" | "class_templates", type: "group" | "class") => sql`
    select ${type}::text as type, item.id::text as id, item.name as title, location.name as detail, false as archived
    from ${sql.raw(`zaltyko.${table}`)} as item
    join zaltyko.locations as location
      on location.organization_id = item.organization_id and location.id = item.location_id
    where item.organization_id = ${org} and item.status = 'active'
      and ${inSites(access, sql`item.location_id`)} and ${matchesAll(sql`item.name`, terms)}
    order by lower(item.name), item.id limit ${PER_TYPE}`;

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
        not athlete.is_active as archived
      from zaltyko.athletes as athlete
      join zaltyko.people as person
        on person.organization_id = athlete.organization_id and person.id = athlete.person_id
      where athlete.organization_id = ${org} and ${visibleAthlete(access, false)}
        and ${matchesAll(searchableName(person), terms)}
      order by athlete.is_active desc, lower(person.family_name), lower(person.given_name), athlete.id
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
        false as archived
      from zaltyko.guardians as guardian
      join zaltyko.people as person
        on person.organization_id = guardian.organization_id and person.id = guardian.person_id
      where guardian.organization_id = ${org} and guardian.is_active
        and (${matchesAll(searchableName(person), terms)} ${byContact})
      order by lower(person.family_name), lower(person.given_name), guardian.id
      limit ${PER_TYPE}`);
  }
  if (access.canSeeMoney) {
    sources.push(sql`
      select 'invoice'::text as type, invoice.id::text as id, invoice.reference as title, null::text as detail, false as archived
      from zaltyko.invoices as invoice
      where invoice.organization_id = ${org} and invoice.status <> 'draft'
        and ${inSites(access, sql`invoice.location_id`)} and ${matchesAll(sql`invoice.reference`, terms)}
      order by invoice.created_at desc, invoice.id limit ${PER_TYPE}`);
  }

  const result = await db.execute(
    sql.join(
      sources.map((source) => sql`(${source})`),
      sql` union all `
    )
  );
  return (result.rows as unknown as Array<SearchResult & { archived: boolean }>).map(({ archived, ...item }) =>
    archived ? { ...item, archived } : item
  );
}
