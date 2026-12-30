/**
 * The adults of a family, for the director: who can be reached and who pays. The list of a club brings one adult with each gymnast,
 * and that is who pays; asking it family by family stopped a club of thirty before its first month.
 * Only owner or administrator with every site. Nothing here creates an account, sends a message or charges.
 */
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { splitFullName } from "@/modules/athlete-import/domain/pasted-athletes";
import { nameKey } from "@/modules/athlete-import/domain/athlete-import-rows";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { assertOrganizationOperationalWritable } from "@/modules/saas-billing/application/organization-usage";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, findOutboxEvent, appendOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { normalizeOwnerGuardianContact, readWrittenPhone } from "../domain/guardian-contact-normalization";

type Executor = Pick<TransactionClient, "execute">;
type Relationship = "parent" | "legal_guardian" | "foster_guardian" | "other";

export interface FamilyAdult {
  guardianId: string;
  name: string;
}

/** The families, of these, where nobody is written down as who pays, with their adults. */
export async function adultsWithoutPayer(executor: Executor, organizationId: string, familyIds: readonly string[]): Promise<Record<string, FamilyAdult[]>> {
  if (!familyIds.length) return {};
  const result = await executor.execute(sql`
    select family.id::text as id, coalesce(jsonb_agg(jsonb_build_object('guardianId', guardian.id,
        'name', btrim(concat_ws(' ', coalesce(nullif(btrim(person.preferred_name), ''), person.given_name), person.family_name)))
      order by link.created_at, link.id) filter (where guardian.id is not null), '[]'::jsonb) as adults
    from zaltyko.families as family
    left join zaltyko.family_guardians as link on link.organization_id = family.organization_id and link.family_id = family.id and link.is_active
    left join zaltyko.guardians as guardian on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
    left join zaltyko.people as person on person.organization_id = guardian.organization_id and person.id = guardian.person_id
    where family.organization_id = ${organizationId}::uuid and family.is_active and family.id = any(${sqlUuidArray([...familyIds])})
      and not exists (select 1 from zaltyko.family_payers as payer
        where payer.organization_id = family.organization_id and payer.family_id = family.id and payer.ends_on is null)
    group by family.id
  `);
  return Object.fromEntries((result.rows as Array<{ id: string; adults: FamilyAdult[] }>).map(({ id, adults }) => [id, adults]));
}

/** Families are shared by every site: only owner or administrator with all of them. */
export async function assertRunsTheClub(tx: TransactionClient, { organizationId, actor }: { organizationId: string; actor: { userId: string; memberId: string } }): Promise<void> {
  const result = await tx.execute(sql`
    select role::text as role, location_scope_mode::text as mode from zaltyko.organization_members
    where organization_id = ${organizationId}::uuid and id = ${actor.memberId}::uuid and user_id = ${actor.userId}::uuid and status = 'active' for share
  `);
  const row = result.rows[0] as { role: string; mode: string } | undefined;
  if (!row || !["owner", "admin"].includes(row.role)) throw new OperationalError("FORBIDDEN", "Solo la dirección o la administración del club pueden cambiar las familias.", 403);
  if (row.mode !== "all") throw new OperationalError("LOCATION_SCOPE_DENIED", "Para cambiar las familias hace falta ver todas las sedes del club.", 403);
  await assertOrganizationOperationalWritable(tx, organizationId);
}

/** The first day of a month, for the club: who pays has to be there before the month that is prepared. */
async function firstDay(tx: TransactionClient, organizationId: string, period: string | null): Promise<string> {
  const result = await tx.execute(sql`
    select date_trunc('month', coalesce((select (now() at time zone site.timezone)::date from zaltyko.locations as site
      where site.organization_id = ${organizationId}::uuid and site.is_active order by site.created_at, site.id limit 1), current_date))::date::text as day
  `);
  const day = (result.rows[0] as { day: string }).day;
  return period && `${period}-01` < day ? `${period}-01` : day;
}

const actor = operationalActorSchema.strict();
export const familyPayersSchema = z
  .object({
    organizationId: z.guid(),
    /** "2027-01": the month that is being prepared. */
    period: z.string().regex(/^20\d{2}-(?:0[1-9]|1[0-2])$/u),
    payers: z.array(z.object({ familyId: z.guid(), guardianId: z.guid() }).strict()).min(1).max(500)
      .refine((all) => new Set(all.map(({ familyId }) => familyId)).size === all.length, "Una familia no puede ir dos veces."),
  })
  .strict();
const setPayersCommand = familyPayersSchema.extend({ actor }).strict();

/** Writes down who pays in each family that has nobody yet. Asking twice changes nothing. */
export async function setFamilyPayers(command: z.input<typeof setPayersCommand>): Promise<{ set: number }> {
  const input = setPayersCommand.parse(command);
  return db.transaction(async (tx) => {
    // Organization first, as every command that touches its families.
    await lockCommand(tx, input.organizationId, "family-payers");
    await assertRunsTheClub(tx, input);
    const free = await adultsWithoutPayer(tx, input.organizationId, input.payers.map(({ familyId }) => familyId));
    // One that already has who pays stays as it is: somebody got there first.
    const payers = input.payers.filter(({ familyId }) => free[familyId]);
    if (payers.some(({ familyId, guardianId }) => !free[familyId]!.some((adult) => adult.guardianId === guardianId)))
      throw new OperationalError("NOT_FOUND", "Una de esas personas ya no está en su familia. Recarga la página.", 409);
    if (payers.length) await writePayers(tx, { ...input, startsOn: await firstDay(tx, input.organizationId, input.period), payers });
    return { set: payers.length };
  });
}

/** Says that one of the adults of a family that has nobody written down is who pays. After the checks of the caller. */
export async function setPayerInTx(tx: TransactionClient, input: { organizationId: string; actor: { userId: string }; familyId: string; guardianId: string }): Promise<void> {
  const { organizationId, familyId, guardianId } = input;
  const adults = (await adultsWithoutPayer(tx, organizationId, [familyId]))[familyId];
  if (!adults?.some((adult) => adult.guardianId === guardianId.toLowerCase())) throw new OperationalError("QUOTE_STALE", "Su familia ha cambiado mientras tanto. Míralo otra vez.", 409);
  await writePayers(tx, { organizationId, actor: input.actor, startsOn: await firstDay(tx, organizationId, null), payers: [{ familyId, guardianId }] });
}

async function writePayers(
  tx: TransactionClient,
  input: { organizationId: string; actor: { userId: string }; startsOn: string; payers: ReadonlyArray<{ familyId: string; guardianId: string }> }
): Promise<void> {
  await tx.execute(sql`
    insert into zaltyko.family_payers (organization_id, family_id, guardian_id, is_primary, starts_on)
    select ${input.organizationId}::uuid, item."familyId", item."guardianId", true, ${input.startsOn}::date
    from jsonb_to_recordset(${JSON.stringify(input.payers)}::jsonb) as item("familyId" uuid, "guardianId" uuid)
  `);
  await appendAuditEntry(tx, {
    organizationId: input.organizationId,
    locationId: null,
    actorUserId: input.actor.userId,
    action: "family.payers_set",
    targetType: "family",
    targetId: input.payers.length === 1 ? input.payers[0]!.familyId : null,
    idempotencyKey: `family-payers:${randomUUID()}`,
    after: { payers: input.payers, startsOn: input.startsOn },
  });
}

const line = (max: number) => z.string().trim().min(1).max(max).refine((value) => !/[\u0000-\u001f\u007f]/u.test(value));
export const familyAdultSchema = z
  .object({
    organizationId: z.guid(),
    name: line(200),
    phone: z.string().trim().max(60).nullable(),
    email: z.string().trim().max(254).nullable(),
    relationship: z.enum(["parent", "legal_guardian", "foster_guardian", "other"]).default("parent"),
    /** The answer to `FamilyMatch`: which family she goes to, or null for one of her own. Without it nothing is joined. */
    sameFamily: z.guid().nullable().optional(),
  })
  .strict();

/** Name and surnames of an adult; one word alone keeps the surname of the girl out of it. */
function adultName(written: string): { givenName: string; familyName: string } {
  const { givenName, familyName } = splitFullName(written);
  if (!familyName) throw new OperationalError("INVALID_RELATION", "Escribe también su apellido.", 422);
  return { givenName: givenName.slice(0, 100), familyName: familyName.slice(0, 100) };
}

/** The club already has somebody with that name and that telephone or e-mail: what the director needs to say if it is the same family. */
export interface FamilyMatch {
  adult: string;
  families: Array<{ familyId: string; gymnasts: string[]; payer: string | null }>;
}

/**
 * Joining two gymnasts in one family shares the fees and what each parent sees, and is undone one by one (family-separation.ts). A name and a
 * telephone can be written by anybody in the public form, so it is asked, never supposed. That person may be in more than one family.
 */
async function askIfSameFamily(tx: TransactionClient, organizationId: string, familyIds: readonly string[], adult: string): Promise<never> {
  const result = await tx.execute(sql`
    select family.id::text as "familyId",
      coalesce((select jsonb_agg(btrim(concat_ws(' ', coalesce(nullif(btrim(girl.preferred_name), ''), girl.given_name), girl.family_name)) order by girl.given_name, girl.family_name)
        from zaltyko.family_members as member
        join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
        join zaltyko.people as girl on girl.organization_id = athlete.organization_id and girl.id = athlete.person_id
        where member.organization_id = family.organization_id and member.family_id = family.id and member.ends_on is null), '[]'::jsonb) as gymnasts,
      (select btrim(concat_ws(' ', coalesce(nullif(btrim(person.preferred_name), ''), person.given_name), person.family_name))
        from zaltyko.family_payers as payer
        join zaltyko.guardians as guardian on guardian.organization_id = payer.organization_id and guardian.id = payer.guardian_id
        join zaltyko.people as person on person.organization_id = guardian.organization_id and person.id = guardian.person_id
        where payer.organization_id = family.organization_id and payer.family_id = family.id and payer.is_primary and payer.ends_on is null
        order by payer.starts_on desc limit 1) as payer
    from zaltyko.families as family
    where family.organization_id = ${organizationId}::uuid and family.id = any(${sqlUuidArray([...familyIds])})
    order by family.created_at, family.id
  `);
  const match: FamilyMatch = { adult, families: result.rows as unknown as FamilyMatch["families"] };
  throw new OperationalError("FAMILY_MATCH", `${adult} ya está en el club. Di si es la misma familia.`, 409, { ...match });
}

interface Home {
  /** Of her place in it. */
  id: string;
  familyId: string;
  hasAdults: boolean;
  hasOthers: boolean;
}

/** The families she is in now, held until the transaction ends. */
async function homesOf(tx: TransactionClient, organizationId: string, athleteId: string): Promise<Home[]> {
  const result = await tx.execute(sql`
    select member.id::text as id, member.family_id::text as "familyId",
      exists (select 1 from zaltyko.family_guardians as link join zaltyko.guardians as guardian
        on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active
        where link.organization_id = member.organization_id and link.family_id = member.family_id and link.is_active) as "hasAdults",
      exists (select 1 from zaltyko.family_members as other where other.organization_id = member.organization_id
        and other.family_id = member.family_id and other.athlete_id <> member.athlete_id) as "hasOthers"
    from zaltyko.family_members as member
    join zaltyko.families as family on family.organization_id = member.organization_id and family.id = member.family_id and family.is_active
    where member.organization_id = ${organizationId}::uuid and member.athlete_id = ${athleteId}::uuid and member.ends_on is null
    order by member.starts_on, member.id for update of member
  `);
  return result.rows as unknown as Home[];
}

/** Her own family, if she had one, was empty but for her: it goes away. */
async function moveTo(tx: TransactionClient, { organizationId, athleteId, familyId, relationship, own }: { organizationId: string; athleteId: string; familyId: string; relationship: Relationship; own?: Home }): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  if (own) {
    await tx.execute(sql`update zaltyko.family_members set family_id = ${familyId}::uuid, updated_at = now() where organization_id = ${org} and id = ${own.id}::uuid`);
    await tx.execute(sql`update zaltyko.families set is_active = false, updated_at = now() where organization_id = ${org} and id = ${own.familyId}::uuid`);
  } else {
    await tx.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on)
      values (${org}, ${familyId}::uuid, ${athleteId}::uuid, ${relationship}, current_date)`);
  }
}

/** Puts a gymnast in the family that was chosen for her, when it is still there and she has nobody yet. After the checks of the caller. */
export async function joinFamilyInTx(tx: TransactionClient, input: { organizationId: string; athleteId: string; familyId: string }): Promise<{ familyId: string; joined: true }> {
  const own = await homesOf(tx, input.organizationId, input.athleteId);
  const there = await tx.execute(sql`select 1 from zaltyko.families where organization_id = ${input.organizationId}::uuid and id = ${input.familyId}::uuid and is_active for share`);
  if (own.length > 1 || own.some(({ hasAdults, hasOthers }) => hasAdults || hasOthers) || !there.rows.length)
    throw new OperationalError("QUOTE_STALE", "Su familia ha cambiado mientras tanto. Míralo otra vez.", 409);
  await moveTo(tx, { ...input, relationship: "parent", own: own[0] });
  return { familyId: input.familyId, joined: true };
}

const EVENT = "family.adult_added";

/** No name, telephone or e-mail: the log and the events never carry them (ADR 0006). */
export async function noteAdultAdded(tx: TransactionClient, input: { organizationId: string; athleteId: string; actor: { userId: string }; idempotencyKey: string }, done: { familyId: string; joined: boolean }): Promise<void> {
  const { organizationId, athleteId, idempotencyKey } = input;
  await appendOutboxEvent(tx, { organizationId, locationId: null, eventName: EVENT, aggregateType: "family", aggregateId: done.familyId, idempotencyKey, payload: { ...done, athleteId } });
  await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: input.actor.userId, action: EVENT, targetType: "family", targetId: done.familyId, idempotencyKey, after: { ...done, athleteId } });
}

/**
 * Adds an adult to the family of a gymnast, inside the caller's transaction and after its checks. If the club already has that same
 * person (same name, and same telephone or e-mail), it asks if the gymnast goes to that family: she may be a sister. Who comes first
 * is who pays.
 */
export async function addFamilyAdultInTx(
  tx: TransactionClient,
  input: {
    organizationId: string;
    athleteId: string;
    actor: { userId: string; memberId: string };
    name: string;
    phone: string | null;
    email: string | null;
    relationship: Relationship;
    /** A telephone or an e-mail that cannot be read is left out instead of refused: nobody is there to correct it. */
    lenient?: boolean;
    sameFamily?: string | null;
    /** Her name alone is enough to ask if it is the same family. Without it, the telephone or the e-mail has to be the same too. */
    byName?: boolean;
  }
): Promise<{ familyId: string; joined: boolean }> {
  const { organizationId, athleteId } = input;
  const org = sql`${organizationId}::uuid`;
  const { givenName, familyName } = adultName(input.name);
  const country = ((await tx.execute(sql`select country_code as country from zaltyko.organizations where id = ${org}`)).rows[0] as { country: string | null } | undefined)?.country ?? null;
  const phone = input.phone ? readWrittenPhone(input.phone, country) : null;
  const mail = input.email ? normalizeOwnerGuardianContact("email", input.email) : null;
  const email = mail?.success ? mail.normalizedValue : null;
  if (!input.lenient) {
    if (input.phone && !phone) throw new OperationalError("INVALID_RELATION", "Ese teléfono no está completo. Si es de otro país, escríbelo con su prefijo.", 422);
    if (input.email && !email) throw new OperationalError("INVALID_RELATION", "Ese correo no está completo.", 422);
  }

  const here = await tx.execute(sql`select 1 from zaltyko.athletes where organization_id = ${org} and id = ${athleteId}::uuid and is_active for share`);
  if (!here.rows.length) throw new OperationalError("NOT_FOUND", "Esa gimnasta ya no está en el club.", 404);
  const own = await homesOf(tx, organizationId, athleteId);

  const same = (phone || email || input.byName ? (await tx.execute(sql`
    select distinct guardian.id::text as "guardianId", person.given_name as "givenName", person.family_name as "familyName", link.family_id::text as "familyId"
    from zaltyko.guardians as guardian
    join zaltyko.people as person on person.organization_id = guardian.organization_id and person.id = guardian.person_id
    join zaltyko.family_guardians as link on link.organization_id = guardian.organization_id and link.guardian_id = guardian.id and link.is_active
    join zaltyko.families as family on family.organization_id = link.organization_id and family.id = link.family_id and family.is_active
    where guardian.organization_id = ${org} and guardian.is_active and (${input.byName ?? false} or exists (select 1 from zaltyko.guardian_contacts as contact
      where contact.organization_id = guardian.organization_id and contact.guardian_id = guardian.id
        and ((contact.kind = 'phone' and contact.normalized_value = ${phone}) or (contact.kind = 'email' and contact.normalized_value = ${email}))))
  `)).rows : []) as Array<{ guardianId: string; givenName: string; familyName: string; familyId: string }>;
  const called = nameKey(`${givenName} ${familyName}`);
  const known = same.filter((one) => nameKey(`${one.givenName} ${one.familyName}`) === called);

  let familyId = own[0]?.familyId ?? null;
  if (familyId && known.some((one) => one.familyId === familyId)) throw new OperationalError("INVALID_RELATION", "Esa persona ya está en su familia.", 409);
  const theirs = new Set(known.map((one) => one.familyId));
  if (input.sameFamily !== null && theirs.size && !own.some(({ hasAdults, hasOthers }) => hasAdults || hasOthers)) {
    const target = input.sameFamily?.toLowerCase();
    // Without an answer, or with one about a family that is no longer hers, it is asked again with what there is now.
    if (!target || !theirs.has(target)) return askIfSameFamily(tx, organizationId, [...theirs], `${known[0]!.givenName} ${known[0]!.familyName}`);
    await moveTo(tx, { organizationId, athleteId, familyId: target, relationship: input.relationship, own: own[0] });
    return { familyId: target, joined: true };
  }

  if (!familyId) {
    familyId = randomUUID();
    await tx.execute(sql`insert into zaltyko.families (id, organization_id) values (${familyId}::uuid, ${org})`);
    await tx.execute(sql`insert into zaltyko.family_members (organization_id, family_id, athlete_id, relationship, starts_on)
      values (${org}, ${familyId}::uuid, ${athleteId}::uuid, ${input.relationship}, current_date)`);
  }
  const [personId, guardianId] = [randomUUID(), randomUUID()];
  await tx.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${personId}::uuid, ${org}, ${givenName}, ${familyName})`);
  await tx.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id) values (${guardianId}::uuid, ${org}, ${personId}::uuid)`);
  await tx.execute(sql`insert into zaltyko.family_guardians (organization_id, family_id, guardian_id, relationship) values (${org}, ${familyId}::uuid, ${guardianId}::uuid, ${input.relationship})`);
  for (const [kind, value] of [["phone", phone], ["email", email]] as const) {
    if (value) await tx.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value, is_primary)
      values (${org}, ${guardianId}::uuid, ${kind}, ${value}, ${value}, true)`);
  }
  if ((await adultsWithoutPayer(tx, organizationId, [familyId]))[familyId])
    await writePayers(tx, { organizationId, actor: input.actor, startsOn: await firstDay(tx, organizationId, null), payers: [{ familyId, guardianId }] });
  return { familyId, joined: false };
}

const addAdultCommand = familyAdultSchema.extend({ athleteId: z.guid(), actor, idempotencyKey: z.string().trim().min(8).max(150) }).strict();

/** The same, as the director asks for it from the record of a gymnast. */
export async function addFamilyAdult(command: z.input<typeof addAdultCommand>): Promise<{ familyId: string; joined: boolean }> {
  const input = addAdultCommand.parse(command);
  return withoutPersonalData("Añadir a una persona a la familia", () => db.transaction(async (tx) => {
    await lockCommand(tx, input.organizationId, input.idempotencyKey);
    await assertRunsTheClub(tx, input);
    const prior = await findOutboxEvent(tx, { organizationId: input.organizationId, eventName: EVENT, idempotencyKey: input.idempotencyKey });
    if (prior) return { familyId: String(prior.payload.familyId), joined: prior.payload.joined === true };
    const done = await addFamilyAdultInTx(tx, input);
    await noteAdultAdded(tx, input, done);
    return done;
  }));
}
