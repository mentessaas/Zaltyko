/**
 * The register of federation licences: whose, what is in the way, asked for, arrived. The club asks for them on the website of its
 * federation; nothing here talks to it. What a family owes is an extra charge of its own, written down with the licence.
 * Only owner and administrator with every site: a federation looks at the whole club. No name ever goes to the log or the events (ADR-0006).
 */
import { createHash, randomUUID } from "node:crypto";

import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { changed, currencyOf, extraNameSchema, prepareInTx, readGymnasts, voidBills } from "@/modules/extra-charges/application/extra-charges";
import { cleanName, type ExtraGymnast, MAX_CENTS, sameThing } from "@/modules/extra-charges/domain/extra-charge";
import { assertRunsTheClub } from "@/modules/families/application/family-adults";
import { deliverNoticeEmails, tellFamilyInTx } from "@/modules/family-access/application/family-notices";
import { isFamilyAccessAvailableForPage } from "@/modules/family-access/application/family-access-storage";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { displayName } from "@/modules/owner-directory/application/access";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, appendOutboxEvent, assertIdempotencyPayload, findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";
import { HARD_MAX_CENTS } from "@/modules/organizations/domain/currencies";
import { assertAmounts } from "@/modules/shared/application/assert-amounts";

import { familyMessages, KIND_MAX, type Licence, LICENCE_STATES, type LicencePrices, LICENCES_AT_ONCE, licenceYear, MAX_KINDS, type Paper, PAPERS, PAPERS_OF } from "../domain/licence";
import { areLicencesOffered } from "./licence-storage";

type Executor = Pick<TransactionClient, "execute">;
const KIND = "licence";

/** A gymnast who can be given one, with who pays for her. */
export interface LicenceGymnast {
  athleteId: string;
  name: string;
  groupIds: string[];
  familyId: string | null;
  payer: boolean;
}

export interface LicenceBook {
  year: number;
  /** The years there is something of, the newest first. */
  years: number[];
  today: string;
  currency: string;
  licences: Licence[];
  /** How the families of those with something missing can be told. */
  reach: Record<string, { portal: boolean; phone: string | null }>;
  /** The name of what the families owe: «Licencia 2027». */
  chargeName: string;
  /** Where the year begins, or whoever comes in later. */
  start: LicencePrices & {
    /** With the kind each one had the year before. */
    who: Record<string, string>;
    club: boolean;
    coaches: string[];
    /** The year it comes from; null when there was none. */
    from: number | null;
  };
  gymnasts: LicenceGymnast[];
  coaches: Array<{ staffProfileId: string; name: string }>;
  /** Who already owes or has paid it, through «Cobrar otra cosa»: nobody is charged twice. */
  charged: string[];
}

/** Owner and administrator with every site. */
export const canKeepLicences = ({ member }: Pick<OwnerScope, "member">): boolean => ["owner", "admin"].includes(member.role) && member.locationScopeMode === "all";

async function offered(): Promise<void> {
  if (!(await areLicencesOffered())) throw new OperationalError("FEATURE_NOT_AVAILABLE", "El registro de licencias todavía no está disponible.", 503);
}

/** The day it is for the club. */
async function clubToday(executor: Executor, organizationId: string): Promise<string> {
  const { rows } = await executor.execute(sql`select timezone from zaltyko.locations where organization_id = ${organizationId}::uuid and is_active order by created_at, id limit 1`);
  return todayIn((rows[0] as { timezone: string } | undefined)?.timezone ?? "Europe/Madrid");
}

const everySite = () => sql`true`;

/** The name of a season that begins in this year: «2026/2027», «2026-27». */
const season = (first: SQL) => sql`((${first})::text || ' *[-/] *(20)?' || right((${first} + 1)::text, 2) || '([^0-9]|$)')`;
/**
 * An extra charge (alias `extra`) that is of the licence of this year, whatever the club has called it: by the year in its name (of a
 * season, its second one) or, without one, by when it was written down. One of the year before never passes for this one's.
 */
const ofYear = (year: SQL) => sql`(extra.kind = ${KIND} and case when extra.name ~ ${season(sql`${year} - 1`)} then true when extra.name ~ ${season(year)} then false
  when extra.name ~ '20[0-9]{2}' then extra.name ~ ('(^|[^0-9])' || ${year}::text || '([^0-9]|$)')
  else extra.created_at >= make_date(${year} - 1, 11, 1) and extra.created_at < make_date(${year}, 11, 1) end)`;
/** What her family was charged for a `licence`. Of several in its year, first one that is not paid: it is paid when all of them are. */
const chargeOf = sql`
  select charge.id, charge.invoice_id, charge.amount_cents, extra.name
  from zaltyko.extra_charges as extra
  join zaltyko.charges as charge on charge.organization_id = extra.organization_id and charge.invoice_line_id = extra.invoice_line_id and charge.status <> 'void'
  where extra.organization_id = licence.organization_id and extra.athlete_id = licence.athlete_id and ${ofYear(sql`licence.year`)}
  order by (charge.status = 'paid'), (lower(extra.name) = lower(licence.charge_name)) desc nulls last, extra.created_at, extra.invoice_line_id limit 1`;

/** The licences of a year, with what each family still owes. `only` when some are enough. */
async function readLicences(executor: Executor, organizationId: string, year: number, only?: SQL): Promise<Licence[]> {
  const { rows } = await executor.execute(sql`
    select licence.id::text as id, licence.holder, licence.athlete_id::text as "athleteId", licence.staff_profile_id::text as "staffProfileId", licence.kind, licence.family_cents as "familyCents", licence.federation_cents as "federationCents",
      licence.state, licence.lacks, licence.told_on::text as "toldOn",
      case licence.holder when 'club' then 'El club' else ${displayName(sql.raw("person"))} end as name,
      case licence.holder when 'club' then 'El club' else coalesce(nullif(btrim(person.preferred_name), ''), person.given_name) end as "givenName",
      owed.amount_cents::float8 as "chargedCents", owed.id::text as "chargeId", coalesce(owed.lines > 1, false) as shared,
      case when owed.id is null and licence.family_cents = 0 then 0 else owed.left_cents end::float8 as "owedCents"
    from zaltyko.federation_licences as licence
    left join zaltyko.athletes as athlete on athlete.organization_id = licence.organization_id and athlete.id = licence.athlete_id
    left join zaltyko.staff_profiles as staff on staff.organization_id = licence.organization_id and staff.id = licence.staff_profile_id
    left join zaltyko.people as person on person.organization_id = licence.organization_id and person.id = coalesce(athlete.person_id, staff.person_id)
    left join lateral (
      select one.id, one.amount_cents, (select count(*) from zaltyko.invoice_lines as line where line.organization_id = licence.organization_id and line.invoice_id = one.invoice_id) as lines,
        greatest(one.amount_cents - coalesce((select sum(allocation.amount_cents) from zaltyko.payment_allocations as allocation
          where allocation.organization_id = licence.organization_id and allocation.charge_id = one.id), 0), 0) as left_cents
      from (${chargeOf}) as one
    ) as owed on true
    where licence.organization_id = ${organizationId}::uuid and licence.year = ${year} ${only ? sql`and ${only}` : sql``}
      -- Whoever left before it was asked for does not need it any more.
      and (licence.state <> 'missing' or licence.holder = 'club' or coalesce(athlete.is_active, staff.is_active))
    order by case licence.holder when 'club' then 0 when 'coach' then 1 else 2 end, lower(person.given_name), lower(person.family_name), licence.id
  `);
  const lines = rows as unknown as Array<Omit<Licence, "groupIds" | "familyId" | "payer" | "twoHomes">>;
  const athletes = lines.flatMap(({ athleteId }) => athleteId ?? []);
  const who = new Map((athletes.length ? await readGymnasts(executor, organizationId, { athletes: sqlUuidArray(athletes), site: everySite }) : []).map((one) => [one.athleteId, one]));
  return lines.map((line) => {
    const her = line.athleteId ? who.get(line.athleteId) : undefined;
    return { ...line, groupIds: her?.groupIds ?? [], familyId: her?.familyId ?? null, payer: her?.payerName ?? null, twoHomes: her?.twoFamilies ?? false };
  });
}

/** How the families of these gymnasts can be told: in the portal, or by a telephone of who pays or, failing that, of any adult. */
async function readReach(organizationId: string, athletes: readonly string[]): Promise<Record<string, { portal: boolean; phone: string | null }>> {
  if (!athletes.length) return {};
  const { rows } = await db.execute(sql`
    select member.athlete_id::text as id, bool_or(guardian.auth_user_id is not null and link.can_view_athletes) as portal,
      (array_agg(contact.value order by (payer.id is not null) desc, link.created_at, link.id) filter (where contact.value is not null))[1] as phone
    from zaltyko.family_members as member
    join zaltyko.families as home on home.organization_id = member.organization_id and home.id = member.family_id and home.is_active
    join zaltyko.family_guardians as link on link.organization_id = home.organization_id and link.family_id = home.id and link.is_active
    join zaltyko.guardians as guardian on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
    left join zaltyko.family_payers as payer on payer.organization_id = home.organization_id and payer.family_id = home.id and payer.guardian_id = guardian.id and payer.ends_on is null
    left join lateral (select one.value from zaltyko.guardian_contacts as one where one.organization_id = guardian.organization_id and one.guardian_id = guardian.id and one.kind = 'phone'
      order by one.is_primary desc, one.id limit 1) as contact on true
    where member.organization_id = ${organizationId}::uuid and member.ends_on is null and member.athlete_id = any(${sqlUuidArray([...athletes])})
    group by member.athlete_id
  `);
  return Object.fromEntries((rows as Array<{ id: string; portal: boolean; phone: string | null }>).map(({ id, ...reach }) => [id, reach]));
}

/** Whoever already has the licence of this year among what her family owes or has paid, under any of its names; the last one first. */
async function readCharged(executor: Executor, organizationId: string, year: number, athletes?: readonly string[]): Promise<Array<{ id: string; name: string; cents: number; federationCents: number | null }>> {
  const { rows } = await executor.execute(sql`
    select extra.athlete_id::text as id, extra.name, line.unit_amount_cents::float8 as cents, extra.federation_cents as "federationCents" from zaltyko.extra_charges as extra
    join zaltyko.invoice_lines as line on line.organization_id = extra.organization_id and line.id = extra.invoice_line_id
    where extra.organization_id = ${organizationId}::uuid and ${ofYear(sql`${year}::integer`)} ${athletes ? sql`and extra.athlete_id = any(${sqlUuidArray([...athletes])})` : sql``}
    order by extra.created_at desc, extra.invoice_line_id
  `);
  return rows as unknown as Array<{ id: string; name: string; cents: number; federationCents: number | null }>;
}

/** Proposed only as a name to begin with: the club writes those of its federation, and always the prices. */
const FIRST_KINDS: Readonly<Record<string, readonly string[]>> = { ES: ["Autonómica", "Nacional"], MX: ["Afiliación anual"] };

/** Null when it is not offered, or not to this person. `scope` is already checked. */
export async function getLicenceBook(scope: OwnerScope, wanted?: number): Promise<LicenceBook | null> {
  if (!canKeepLicences(scope) || !(await areLicencesOffered())) return null;
  const organizationId = scope.organization.id;
  const org = sql`${organizationId}::uuid`;
  const [today, country, known] = await Promise.all([
    clubToday(db, organizationId),
    db.execute(sql`select country_code as code from zaltyko.organizations where id = ${org}`),
    db.execute(sql`select distinct year from zaltyko.federation_licences where organization_id = ${org} order by year desc`),
  ]);
  const years = (known.rows as Array<{ year: number }>).map(({ year }) => year);
  const next = licenceYear(today);
  const year = wanted && (years.includes(wanted) || wanted === next) ? wanted : next;
  const before = years.find((one) => one < year) ?? null;
  const [licences, last, gymnasts, coaches, charged, currency] = await Promise.all([
    readLicences(db, organizationId, year),
    // This year's prices when it has begun: whoever comes in later pays the same.
    db.execute(sql`select holder, athlete_id::text as "athleteId", staff_profile_id::text as "staffProfileId", kind, family_cents as "familyCents", federation_cents as "federationCents", year
      from zaltyko.federation_licences where organization_id = ${org} and year in (${year}, ${before ?? year}) order by year desc, created_at desc, id`),
    readGymnasts(db, organizationId, { site: everySite }),
    db.execute(sql`select staff.id::text as "staffProfileId", ${displayName(sql.raw("person"))} as name from zaltyko.staff_profiles as staff
      join zaltyko.people as person on person.organization_id = staff.organization_id and person.id = staff.person_id
      where staff.organization_id = ${org} and staff.is_active order by lower(person.given_name), lower(person.family_name), staff.id limit 200`),
    readCharged(db, organizationId, year),
    currencyOf(db, organizationId),
  ]);
  const rows = last.rows as Array<{ holder: string; athleteId: string | null; staffProfileId: string | null; kind: string | null; familyCents: number; federationCents: number; year: number }>;
  const started = licences.length > 0;
  const past = started ? [] : rows.filter((row) => row.year === before);
  const kinds: LicencePrices["kinds"] = [];
  for (const { kind, familyCents, federationCents } of rows) if (kind && !kinds.some(({ name }) => sameThing(name, kind)) && kinds.length < MAX_KINDS) kinds.push({ name: kind, familyCents, federationCents });
  if (!kinds.length) {
    const code = (country.rows[0] as { code: string }).code;
    // A club that has charged them through «Cobrar otra cosa» has already said a price.
    kinds.push(...(FIRST_KINDS[code] ?? ["Anual"]).map((name, index) => ({ name, familyCents: index ? null : (charged[0]?.cents ?? null), federationCents: index ? null : (charged[0]?.federationCents ?? null) })));
  }
  const active = new Set(gymnasts.map(({ athleteId }) => athleteId));
  const who: Record<string, string> = {};
  for (const { athleteId, kind } of past) if (athleteId && kind && active.has(athleteId)) who[athleteId] = kind;
  if (!started && !past.length) for (const { id } of charged) if (active.has(id)) who[id] = kinds[0]!.name;
  const team = coaches.rows as unknown as LicenceBook["coaches"];
  return {
    year, years, today, currency, licences, coaches: team,
    // What the club has already called it this year, or our proposal. Always with its year: the same name would be taken the year after.
    chargeName: charged.find(({ name }) => name.includes(String(year)))?.name ?? `Licencia ${year}`,
    reach: await readReach(organizationId, licences.flatMap((one) => (one.athleteId && one.state === "missing" ? one.athleteId : []))),
    start: {
      kinds, who, from: past.length ? before : null,
      clubCents: rows.find(({ holder }) => holder === "club")?.federationCents ?? null,
      coachCents: rows.find(({ holder }) => holder === "coach")?.federationCents ?? null,
      club: past.some(({ holder }) => holder === "club"),
      coaches: past.flatMap(({ staffProfileId }) => (staffProfileId && team.some((one) => one.staffProfileId === staffProfileId) ? staffProfileId : [])),
    },
    gymnasts: gymnasts.map(({ athleteId, name, groupIds, familyId, familyPayerId }) => ({ athleteId, name, groupIds, familyId, payer: Boolean(familyPayerId) })),
    charged: [...new Set(charged.map(({ id }) => id))],
  };
}

const actor = operationalActorSchema.strict();
const price = z.number().int().min(0).max(HARD_MAX_CENTS);
const kindName = z.string().max(200).transform(cleanName).pipe(z.string().min(1).max(KIND_MAX).refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)));
const unique = (all: readonly string[]) => new Set(all.map((one) => one.toLowerCase())).size === all.length;
export const prepareLicencesSchema = z
  .object({
    organizationId: z.guid(),
    year: z.number().int().min(2020).max(2100),
    chargeName: extraNameSchema,
    /** Until when each family can pay it. */
    dueDate: z.iso.date(),
    kinds: z.array(z.object({ name: kindName, familyCents: price, federationCents: price }).strict()).max(MAX_KINDS).refine((all) => unique(all.map(({ name }) => name))),
    athletes: z.array(z.object({ athleteId: z.guid(), kind: kindName }).strict()).max(LICENCES_AT_ONCE).refine((all) => unique(all.map(({ athleteId }) => athleteId))),
    clubCents: price.nullable(),
    coaches: z.object({ federationCents: price, staffProfileIds: z.array(z.guid()).min(1).max(200).refine(unique) }).strict().nullable(),
  })
  .strict()
  .refine(({ chargeName, year }) => chargeName.includes(String(year)))
  .refine(({ athletes, clubCents, coaches }) => athletes.length > 0 || clubCents !== null || coaches !== null)
  .refine(({ athletes, kinds }) => athletes.every(({ kind }) => kinds.some(({ name }) => sameThing(name, kind))));
const key = z.string().trim().min(8).max(100);
const prepareCommand = prepareLicencesSchema.and(z.object({ actor, idempotencyKey: key }));
const PREPARED = "licences.prepared";
const print = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export interface PreparedLicences {
  licences: number;
  /** For how many a family owes it from now on. */
  charged: number;
}

/** Writes down who needs one this year and what each family owes for it. All or nothing; asking twice is the same request. */
export async function prepareLicences(command: z.input<typeof prepareCommand>): Promise<PreparedLicences> {
  const { actor: who, idempotencyKey, ...input } = prepareCommand.parse(command);
  const { organizationId, year, chargeName } = input;
  await offered();
  return withoutPersonalData("Preparar licencias", () =>
    db.transaction(async (tx) => {
      const org = sql`${organizationId}::uuid`;
      await lockCommand(tx, organizationId, idempotencyKey);
      await assertRunsTheClub(tx, { organizationId, actor: who });
      assertAmounts(await currencyOf(tx, organizationId), MAX_CENTS, input.clubCents, input.coaches?.federationCents, ...input.kinds.flatMap(({ familyCents, federationCents }) => [familyCents, federationCents]));
      const commandFingerprint = print(input);
      const prior = await findOutboxEvent(tx, { organizationId, eventName: PREPARED, idempotencyKey });
      if (prior) {
        assertIdempotencyPayload(prior.payload, { commandFingerprint });
        return { licences: Number(prior.payload.licences), charged: Number(prior.payload.charged) };
      }
      const today = await clubToday(tx, organizationId);
      if (year !== licenceYear(today) && year !== Number(today.slice(0, 4))) throw new OperationalError("INVALID_DATE_RANGE", "Ese año no se puede preparar ahora.", 422);

      const ids = input.athletes.map(({ athleteId }) => athleteId);
      const found = ids.length ? await readGymnasts(tx, organizationId, { athletes: sqlUuidArray(ids), site: everySite }) : [];
      if (found.length !== ids.length) throw changed();
      const coaches = input.coaches?.staffProfileIds ?? [];
      const team = coaches.length ? await tx.execute(sql`select 1 from zaltyko.staff_profiles where organization_id = ${org} and is_active and id = any(${sqlUuidArray(coaches)}) for share`) : null;
      if (team && team.rows.length !== coaches.length) throw changed();
      const taken = await tx.execute(sql`select 1 from zaltyko.federation_licences where organization_id = ${org} and year = ${year}
        and (athlete_id = any(${sqlUuidArray(ids)}) or staff_profile_id = any(${sqlUuidArray(coaches)}) or (holder = 'club' and ${input.clubCents !== null})) limit 1`);
      if (taken.rows.length) throw changed();

      // Under any name of this year: nobody is charged twice because the club called it another way.
      const owes = new Map((ids.length ? await readCharged(tx, organizationId, year, ids) : []).reverse().map((one) => [one.id, one]));
      const kindOf = new Map(input.athletes.map(({ athleteId, kind }) => [athleteId.toLowerCase(), input.kinds.find(({ name }) => sameThing(name, kind))!]));
      let charged = 0;
      for (const [index, kind] of input.kinds.entries()) {
        // Without who pays, or with two homes, nobody is chosen for them: the licence is written down and what is missing is said on it.
        const pay = found.filter((one: ExtraGymnast) => kindOf.get(one.athleteId) === kind && !owes.has(one.athleteId) && one.familyPayerId && !one.twoFamilies);
        if (!kind.familyCents || !pay.length) continue;
        await prepareInTx(
          tx,
          {
            organizationId, locationId: null, sites: null, actor: who, kind: KIND, name: chargeName, cents: kind.familyCents, returningCents: null, federationCents: kind.federationCents,
            dueDate: input.dueDate, athleteIds: pay.map(({ athleteId }) => athleteId), expectedCents: kind.familyCents * pay.length, idempotencyKey: `${idempotencyKey}:${index}`,
          },
          // Each in its own invoice: one that is not needed after all is taken back without touching her sister's.
          { each: true }
        );
        charged += pay.length;
      }
      const lines = [
        ...(input.clubCents === null ? [] : [{ holder: "club", federation_cents: input.clubCents }]),
        ...coaches.map((staff) => ({ holder: "coach", staff_profile_id: staff, federation_cents: input.coaches!.federationCents })),
        ...ids.map((id) => {
          const kind = kindOf.get(id.toLowerCase())!;
          const charge = owes.get(id.toLowerCase());
          const cents = charge?.cents ?? kind.familyCents;
          return { holder: "athlete", athlete_id: id, kind: kind.name, family_cents: cents, charge_name: cents ? (charge?.name ?? chargeName) : null, federation_cents: kind.federationCents };
        }),
      ];
      await tx.execute(sql`
        insert into zaltyko.federation_licences (organization_id, year, holder, athlete_id, staff_profile_id, kind, charge_name, family_cents, federation_cents, created_by_member_id)
        select ${org}, ${year}, one.holder, one.athlete_id, one.staff_profile_id, one.kind, one.charge_name, coalesce(one.family_cents, 0), one.federation_cents, ${who.memberId}::uuid
        from jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) as one(holder text, athlete_id uuid, staff_profile_id uuid, kind text, charge_name text, family_cents integer, federation_cents integer)
      `);
      const done = { licences: lines.length, charged };
      const about = { year, ...done };
      await appendOutboxEvent(tx, { organizationId, locationId: null, eventName: PREPARED, aggregateType: "organization", aggregateId: organizationId, idempotencyKey, payload: { ...about, commandFingerprint } });
      await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: who.userId, action: PREPARED, targetType: "organization", targetId: organizationId, idempotencyKey, after: about });
      return done;
    })
  );
}

/** A page left open since the year before changes nothing of it. */
const assertNotOver = (year: number, today: string) => {
  if (year < Number(today.slice(0, 4))) throw new OperationalError("INVALID_DATE_RANGE", "Ese año ya ha terminado.", 422);
};
const ids = z.array(z.guid()).min(1).max(1000).refine(unique);
const state = z.enum(LICENCE_STATES);
/** One step forward, or back when it was a mistake. */
const STEPS: ReadonlyArray<readonly [string, string]> = [["missing", "requested"], ["requested", "held"], ["held", "requested"], ["requested", "missing"]];
export const changeLicencesSchema = z
  .object({
    organizationId: z.guid(),
    ids,
    change: z.union([
      z.object({ from: state, to: state }).strict().refine(({ from, to }) => STEPS.some(([one, other]) => one === from && other === to)),
      z.object({ lacks: z.array(z.enum(PAPERS)).max(PAPERS.length).refine(unique) }).strict(),
      /** Told by hand, with a message of WhatsApp. */
      z.object({ told: z.literal(true) }).strict(),
    ]),
  })
  .strict();
const changeCommand = changeLicencesSchema.extend({ actor }).strict();

/** Moves some of them, or says what is missing. Repeating it after a lost answer changes nothing. */
export async function changeLicences(command: z.input<typeof changeCommand>): Promise<{ changed: number }> {
  const { organizationId, ids: some, change, actor: who } = changeCommand.parse(command);
  await offered();
  return withoutPersonalData("Cambiar licencias", () =>
    db.transaction(async (tx) => {
      const org = sql`${organizationId}::uuid`;
      const idempotencyKey = `licences:${randomUUID()}`;
      await lockCommand(tx, organizationId, idempotencyKey);
      await assertRunsTheClub(tx, { organizationId, actor: who });
      const { rows } = await tx.execute(sql`select id::text as id, holder, state, lacks, year from zaltyko.federation_licences where organization_id = ${org} and id = any(${sqlUuidArray(some)}) order by id for update`);
      const lines = rows as Array<{ id: string; holder: Licence["holder"]; state: Licence["state"]; lacks: Paper[]; year: number }>;
      if (lines.length !== some.length) throw changed();
      const today = await clubToday(tx, organizationId);
      for (const line of lines) assertNotOver(line.year, today);
      const all = sql`organization_id = ${org} and id = any(${sqlUuidArray(some)})`;
      if ("to" in change) {
        const left = lines.filter((line) => line.state !== change.to);
        if (left.some((line) => line.state !== change.from)) throw changed();
        if (!left.length) return { changed: 0 };
        const day = sql`${today}::date`;
        await tx.execute(sql`update zaltyko.federation_licences set state = ${change.to}, updated_at = now(),
          ${change.to === "requested" ? (change.from === "missing" ? sql`requested_on = ${day}, lacks = '{}'` : sql`held_on = null`) : change.to === "held" ? sql`held_on = ${day}` : sql`requested_on = null`}
          where ${all} and state = ${change.from}`);
        // One entry for each: what happened to a licence can be followed, by its number and never by a name.
        for (const line of left)
          await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: who.userId, action: "licence.moved", targetType: "federation_licence", targetId: line.id, idempotencyKey: `${idempotencyKey}:${line.id}`, before: { state: change.from }, after: { state: change.to, year: line.year } });
        return { changed: left.length };
      }
      if (lines.some((line) => line.state !== "missing")) throw changed();
      if ("told" in change) {
        await tx.execute(sql`update zaltyko.federation_licences set told_on = ${today}::date, updated_at = now() where ${all}`);
        return { changed: lines.length };
      }
      const lacks = PAPERS.filter((paper) => change.lacks.includes(paper));
      if (lines.some((line) => lacks.some((paper) => !PAPERS_OF[line.holder].includes(paper)))) throw new OperationalError("INVALID_RELATION", "Eso no se pide para esa licencia.", 422);
      // Something new is missing: what she was told is no longer all of it.
      await tx.execute(sql`update zaltyko.federation_licences set lacks = ${`{${lacks.join(",")}}`}::text[], updated_at = now(),
        told_on = case when lacks @> ${`{${lacks.join(",")}}`}::text[] then told_on end where ${all}`);
      return { changed: lines.length };
    })
  );
}

export const dropLicenceSchema = z.object({ organizationId: z.guid(), id: z.guid() }).strict();
const dropCommand = dropLicenceSchema.extend({ actor }).strict();

/**
 * She does not need it this year after all. What her family owed goes with it while nobody has paid any of it. What is paid stays: giving
 * the money back is for the club.
 */
export async function dropLicence(command: z.input<typeof dropCommand>): Promise<{ debt: "none" | "voided" | "kept" }> {
  const { organizationId, id, actor: who } = dropCommand.parse(command);
  await offered();
  return withoutPersonalData("Quitar una licencia", () =>
    db.transaction(async (tx) => {
      const org = sql`${organizationId}::uuid`;
      const idempotencyKey = `licence-drop:${randomUUID()}`;
      await lockCommand(tx, organizationId, idempotencyKey);
      await assertRunsTheClub(tx, { organizationId, actor: who });
      const { rows } = await tx.execute(sql`
        select licence.year, one.invoice_id::text as "invoiceId" from zaltyko.federation_licences as licence left join lateral (${chargeOf}) as one on true
        where licence.organization_id = ${org} and licence.id = ${id}::uuid and licence.state = 'missing' for update of licence`);
      const line = rows[0] as { year: number; invoiceId: string | null } | undefined;
      if (!line) throw changed();
      assertNotOver(line.year, await clubToday(tx, organizationId));
      await tx.execute(sql`delete from zaltyko.federation_licences where organization_id = ${org} and id = ${id}::uuid`);
      const bill = line.invoiceId
        ? ((await tx.execute(sql`
            select invoice.id::text as id, invoice.location_id::text as "locationId", (select count(*)::int from zaltyko.invoice_lines as line where line.organization_id = invoice.organization_id and line.invoice_id = invoice.id) as lines,
              (invoice.status <> 'issued' or exists (select 1 from zaltyko.charges as charge join zaltyko.payment_allocations as allocation on allocation.organization_id = charge.organization_id and allocation.charge_id = charge.id
                where charge.organization_id = invoice.organization_id and charge.invoice_id = invoice.id)) as touched
            from zaltyko.invoices as invoice where invoice.organization_id = ${org} and invoice.id = ${line.invoiceId}::uuid
          `)).rows[0] as { id: string; locationId: string; lines: number; touched: boolean })
        : undefined;
      // One written down with her sister's, through «Cobrar otra cosa», is taken back there.
      const free = bill && !bill.touched && bill.lines === 1;
      if (free) await voidBills(tx, { organizationId, actor: who, key: idempotencyKey, kind: KIND, bills: [bill] });
      const debt = !bill ? "none" : free ? "voided" : "kept";
      await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: who.userId, action: "licence.dropped", targetType: "federation_licence", targetId: id, idempotencyKey, after: { year: line.year, debt } });
      return { debt };
    })
  );
}

export const tellFamiliesSchema = z.object({ organizationId: z.guid(), year: z.number().int().min(2020).max(2100) }).strict();
const tellCommand = tellFamiliesSchema.extend({ actor }).strict();

/** A message can go through the portal: the questions to families made room for one that is of no group. */
export const canTellFamilies = async (): Promise<boolean> => (await isFamilyAccessAvailableForPage()) && (await areFamilyAnswersAvailable());

/**
 * Tells each family what is missing for its gymnasts, and nothing of the others. Once a day at most. Who does not come into the portal is
 * left for the club, with a message ready for WhatsApp. The text is written here: what the screen shows is the same function.
 */
export async function tellFamilies(command: z.input<typeof tellCommand>): Promise<{ told: number; /** The licences of who already knows today, now or before: a request that is repeated says the same. */ ids: string[] }> {
  const { organizationId, year, actor: who } = tellCommand.parse(command);
  await offered();
  if (!(await canTellFamilies())) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Todavía no se puede avisar a las familias desde aquí.", 503);
  const told = await withoutPersonalData("Avisar de las licencias", () =>
    db.transaction(async (tx) => {
      await lockCommand(tx, organizationId, `licences-tell:${year}`);
      await assertRunsTheClub(tx, { organizationId, actor: who });
      const today = await clubToday(tx, organizationId);
      assertNotOver(year, today);
      const licences = await readLicences(tx, organizationId, year, sql`licence.state = 'missing' and licence.lacks <> '{}'`);
      let families = 0;
      const about: string[] = [];
      for (const message of familyMessages(year, licences)) {
        if (message.licenceIds.every((one) => licences.find(({ id }) => id === one)!.toldOn === today)) {
          about.push(...message.licenceIds);
          continue;
        }
        const reached = await tellFamilyInTx(tx, { organizationId, memberId: who.memberId, athleteIds: message.athleteIds, title: message.title, body: message.body, about: ["licence", year, today, ...message.licenceIds, print(message.body)] });
        if (!reached) continue;
        families += 1;
        about.push(...message.licenceIds);
        await tx.execute(sql`update zaltyko.federation_licences set told_on = ${today}::date, updated_at = now() where organization_id = ${organizationId}::uuid and id = any(${sqlUuidArray(message.licenceIds)})`);
      }
      if (families) await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: who.userId, action: "licences.families_told", targetType: "organization", targetId: organizationId, idempotencyKey: `licences-tell:${randomUUID()}`, after: { year, families } });
      return { told: families, ids: about };
    })
  );
  // Saved already: an e-mail that does not leave now is for the daily round.
  if (told.told) await deliverNoticeEmails({ organizationId }).catch(() => undefined);
  return told;
}
