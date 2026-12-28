/**
 * The enrolment of a girl who joins. A club that charges one is asked at that moment, with the last price already there, so that
 * nobody has to remember it later. It writes who pays and what she owes in one transaction: both or neither.
 * Always by hand and only for owner and administrator. The family of a gymnast is shared by every site, so whoever has only some of
 * them is asked only when who pays is already written down.
 */
import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { nameKey } from "@/modules/athlete-import/domain/athlete-import-rows";
import { addFamilyAdultInTx, assertRunsTheClub, familyAdultSchema, joinFamilyInTx, noteAdultAdded } from "@/modules/families/application/family-adults";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { directoryAccess, inSites } from "@/modules/owner-directory/application/access";
import { todayIn } from "@/modules/scheduling/domain/calendar";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { type JoinCharged, type JoinedWithout, type JoinQuestion, MAX_CENTS, proposedName, sameThing, seasonStart } from "../domain/extra-charge";
import { isExtraChargesOffered } from "./extra-charge-storage";
import { at, changed, currencyOf, EVENT, extraNameSchema, offered, prepareInTx, readGymnasts } from "./extra-charges";

type Executor = Pick<TransactionClient, "execute">;
const KIND = "enrolment";
/** After so many days nobody insists. */
const INSIST_DAYS = 30;

interface Enrolment {
  name: string;
  cents: number;
  /** When it was first charged. Null when the one of this season has not been yet. */
  firstAt: string | null;
}

/**
 * The enrolment of the season that runs, as the club calls it, and its last price for whoever was new. What was first charged in June
 * or July is already of the season to come: clubs renew before the summer. Null for a club that has never charged one.
 */
async function readEnrolment(executor: Executor, organizationId: string, today: string): Promise<Enrolment | null> {
  const result = await executor.execute(sql`
    with one as (
      select lower(extra.name) as key, extra.name, extra.created_at, line.unit_amount_cents as cents, max(extra.created_at) over (partition by lower(extra.name)) as last_at
      from zaltyko.extra_charges as extra
      join zaltyko.invoice_lines as line on line.organization_id = extra.organization_id and line.id = extra.invoice_line_id
      where extra.organization_id = ${organizationId}::uuid and extra.kind = ${KIND}
    )
    -- A big club is written in parts a few seconds apart, and whoever was already here may pay less: the highest of the last hour.
    select (array_agg(name order by created_at desc))[1] as name, max(cents) filter (where created_at > last_at - interval '1 hour')::float8 as cents,
      min(created_at)::text as "firstAt", min(created_at) >= ${`${seasonStart(today)}-06-01`}::date as "thisSeason"
    from one group by key order by max(created_at) desc, key limit 50
  `);
  const all = result.rows as unknown as Array<Enrolment & { firstAt: string; thisSeason: boolean }>;
  if (!all[0]) return null;
  const name = proposedName(KIND, today);
  const now = all.find(({ thisSeason }) => thisSeason) ?? all.find((one) => sameThing(one.name, name));
  return now ? { name: now.name, cents: now.cents, firstAt: now.firstAt } : { name, cents: all[0].cents, firstAt: null };
}

const has = (organizationId: string, name: string) => sql`exists (select 1 from zaltyko.extra_charges as extra
  where extra.organization_id = ${organizationId}::uuid and extra.kind = ${KIND} and lower(extra.name) = lower(${name}) and extra.athlete_id = athlete.id)`;

/** Whoever pays for girls who train here with her same two surnames. One surname alone is too common to say anything. */
async function sameSurnames(executor: Executor, organizationId: string, athleteId: string): Promise<JoinQuestion["families"]> {
  const { rows } = await executor.execute(sql`
    select athlete.id::text as id, coalesce(nullif(btrim(person.preferred_name), ''), person.given_name) as given, person.family_name as surnames
    from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${organizationId}::uuid and (athlete.is_active or athlete.id = ${athleteId}::uuid)
    order by lower(person.given_name), athlete.id
  `);
  const all = rows as Array<{ id: string; given: string; surnames: string }>;
  const hers = nameKey(all.find(({ id }) => id === athleteId.toLowerCase())?.surnames ?? "");
  if (!hers.includes(" ")) return [];
  const sisters = new Map(all.filter(({ id, surnames }) => id !== athleteId.toLowerCase() && nameKey(surnames) === hers).map(({ id, given }) => [id, given]));
  if (!sisters.size) return [];
  const families = new Map<string, JoinQuestion["families"][number]>();
  for (const one of await readGymnasts(executor, organizationId, { athletes: sqlUuidArray([...sisters.keys()]), site: () => sql`true` })) {
    if (!one.familyId || !one.payerName) continue;
    const family = families.get(one.familyId) ?? { familyId: one.familyId, payer: one.payerName, gymnasts: [] };
    family.gymnasts.push(sisters.get(one.athleteId)!);
    families.set(one.familyId, family);
  }
  return [...families.values()];
}

const todayOf = (scope: OwnerScope, locationId?: string) => todayIn((scope.locations.find(({ id }) => id === locationId) ?? scope.locations[0])?.timezone ?? "Europe/Madrid");

/** What to ask about her enrolment, or null when there is nothing to ask. `scope` is already checked. */
export async function getJoinQuestion(scope: OwnerScope, athleteId: string): Promise<JoinQuestion | null> {
  const access = directoryAccess(scope);
  if (!access.canSeeMoney || !(await isExtraChargesOffered())) return null;
  const { organizationId } = access;
  const [her] = await readGymnasts(db, organizationId, { athletes: sqlUuidArray([athleteId]), site: (column) => inSites(access, column) });
  if (!her || her.twoFamilies || (!her.payerName && !access.canSeeFamily)) return null;
  const today = todayOf(scope, her.locationId);
  const enrolment = await readEnrolment(db, organizationId, today);
  if (!enrolment) return null;
  const already = await db.execute(sql`select 1 from zaltyko.athletes as athlete where athlete.organization_id = ${organizationId}::uuid and athlete.id = ${athleteId}::uuid and ${has(organizationId, enrolment.name)}`);
  if (already.rows.length) return null;
  const [currency, families] = await Promise.all([currencyOf(db, organizationId), her.payerName ? [] : sameSurnames(db, organizationId, athleteId)]);
  return { name: enrolment.name, cents: enrolment.cents, currency, today, payer: her.payerName, families };
}

/**
 * Who came in after the enrolment of this season was first charged and does not have it, for a month. Whoever was already here and was
 * left out of it on purpose is not said.
 */
export async function listJoinedWithout(scope: OwnerScope): Promise<JoinedWithout[]> {
  const access = directoryAccess(scope);
  if (!access.canSeeMoney || !(await isExtraChargesOffered())) return [];
  const { organizationId } = access;
  const enrolment = await readEnrolment(db, organizationId, todayOf(scope));
  if (!enrolment?.firstAt) return [];
  const { rows } = await db.execute(sql`
    select athlete.id::text as id, coalesce(nullif(btrim(person.preferred_name), ''), person.given_name) as given from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${organizationId}::uuid and athlete.is_active
      and athlete.created_at > greatest(${enrolment.firstAt}::timestamptz, now() - make_interval(days => ${INSIST_DAYS})) and not ${has(organizationId, enrolment.name)}
    limit 500
  `);
  const given = new Map((rows as Array<{ id: string; given: string }>).map((one) => [one.id, one.given]));
  if (!given.size) return [];
  const found = await readGymnasts(db, organizationId, { athletes: sqlUuidArray([...given.keys()]), site: (column) => inSites(access, column) });
  return found
    .filter((one) => !one.twoFamilies && (one.payerName || access.canSeeFamily))
    .map(({ athleteId, name, groupIds }) => ({ athleteId, name, givenName: given.get(athleteId)!, groupIds }));
}

const { name: adultName, phone, sameFamily } = familyAdultSchema.shape;
export const chargeJoiningSchema = z
  .object({
    organizationId: z.guid(),
    /** The site chosen on the screen. Null: every one of hers. */
    locationId: z.guid().nullable(),
    athleteId: z.guid(),
    name: extraNameSchema,
    cents: z.number().int().min(1).max(MAX_CENTS),
    dueDate: z.iso.date(),
    /** Null: who pays is already written down. Otherwise, the family of her sisters or somebody new. */
    payer: z.union([z.object({ familyId: z.guid() }).strict(), z.object({ name: adultName, phone, sameFamily }).strict()]).nullable(),
  })
  .strict();
const chargeCommand = chargeJoiningSchema.extend({ actor: operationalActorSchema.strict(), sites: z.array(z.guid()).max(500).nullable(), idempotencyKey: z.string().trim().min(8).max(120) }).strict();

/** Writes down who pays for her, if it was missing, and that she owes the enrolment. It charges nobody. */
export async function chargeJoining(command: z.input<typeof chargeCommand>): Promise<JoinCharged> {
  const { athleteId, payer, cents, ...input } = chargeCommand.parse(command);
  const { organizationId, actor, sites, idempotencyKey } = input;
  await offered();
  return withoutPersonalData("Cobrar la matrícula al apuntar", () =>
    db.transaction(async (tx) => {
      const her = async () => (await readGymnasts(tx, organizationId, { athletes: sqlUuidArray([athleteId]), site: at(sites) }))[0];
      await lockCommand(tx, organizationId, idempotencyKey);
      if (payer && !(await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey }))) {
        await assertRunsTheClub(tx, { organizationId, actor });
        const now = await her();
        // Somebody wrote who pays meanwhile: what she has on the screen is no longer true.
        if (!now || now.twoFamilies || now.familyPayerId) throw changed();
        const done =
          "familyId" in payer
            ? await joinFamilyInTx(tx, { organizationId, athleteId, familyId: payer.familyId })
            : await addFamilyAdultInTx(tx, { organizationId, athleteId, actor, ...payer, email: null, relationship: "parent", byName: true });
        await noteAdultAdded(tx, { organizationId, athleteId, actor, idempotencyKey: `${idempotencyKey}:adult` }, done);
      }
      await prepareInTx(tx, { ...input, kind: KIND, cents, returningCents: null, federationCents: null, athleteIds: [athleteId], expectedCents: cents });
      const now = await her();
      const { rows } = await tx.execute(sql`
        select charge.id::text as "chargeId", charge.amount_cents::float8 as cents, charge.currency,
          exists (select 1 from zaltyko.family_guardians as link
            join zaltyko.guardians as guardian on guardian.organization_id = link.organization_id and guardian.id = link.guardian_id and guardian.is_active and guardian.auth_user_id is not null
            where link.organization_id = charge.organization_id and link.family_id = charge.family_id and link.is_active) as sees
        from zaltyko.extra_charges as extra
        join zaltyko.charges as charge on charge.organization_id = extra.organization_id and charge.invoice_line_id = extra.invoice_line_id
        where extra.organization_id = ${organizationId}::uuid and extra.kind = ${KIND} and lower(extra.name) = lower(${input.name}) and extra.athlete_id = ${athleteId}::uuid
      `);
      return { ...(rows[0] as unknown as Omit<JoinCharged, "payer">), payer: now?.payerName ?? "" };
    })
  );
}
