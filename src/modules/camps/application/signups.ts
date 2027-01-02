import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { CAMP_CONSENT_VERSION, signupKeySchema, type CreateSignup, type PlaceView, type PublicCamp, type SignupAction, type SignupState } from "../domain/camp";
import { campsOff, fillPlaces, lockCamp } from "./camps";
import { isClosed, publicCamp, readCampRow, type Executor } from "./read";
import { areCampsOffered } from "./storage";

const noCamp = () => new OperationalError("NOT_FOUND", "Este campus ya no está.", 404);
const closed = () => new OperationalError("INVALID_STATE_TRANSITION", "Ya no se puede apuntar a nadie. Escribe al club.", 409);
const gone = () => new OperationalError("NOT_FOUND", "Esta plaza ya no existe.", 404);
const changed = () => new OperationalError("VERSION_CONFLICT", "Esta plaza ha cambiado. Recarga la página para ver cómo está.", 409);
/** Sisters and cousins, with one email; and no more emails than these in a day to an address that has not answered. */
const MOST_BY_EMAIL = 5;

/** The public page. The same nothing for a wrong link, a club that is closed and the switch off. */
export async function readPublicCamp(token: string, now = new Date()): Promise<PublicCamp | null> {
  const parsed = signupKeySchema.safeParse(token);
  if (!parsed.success || !(await areCampsOffered())) return null;
  const row = await readCampRow(db, sql`camp.token = ${parsed.data} and camp.names_erased_at is null`);
  return row && publicCamp(row, now);
}

/**
 * Writes who wants to go. It holds no place yet: anybody can type any address, so it counts when somebody presses in the email, and the key goes
 * only there. `campId` is for the limit by camp of the route.
 */
export async function createSignup({ campToken, ...request }: CreateSignup, now = new Date()): Promise<{ id: string; replayed: boolean }> {
  if (!(await areCampsOffered())) throw campsOff();
  return withoutPersonalData("Apuntar al campus", () => db.transaction(async (tx) => {
    const found = await readCampRow(tx, sql`camp.token = ${campToken}`);
    if (!found) throw noCamp();
    const row = await lockCamp(tx, found.organizationId, found.id);
    if (!row) throw noCamp();
    if (isClosed(row, now)) throw closed();
    const age = Number(row.startsOn.slice(0, 4)) - request.athleteBirthYear;
    if (age < row.ageFrom || age > row.ageTo) throw new OperationalError("INVALID_RELATION", `Este campus es de ${row.ageFrom} a ${row.ageTo} años.`, 400);
    if (!row.outsiders && !request.ours) throw new OperationalError("INVALID_RELATION", "Este campus es solo para gimnastas del club.", 400);
    const mine = sql`organization_id = ${row.organizationId}::uuid and camp_id = ${row.id}::uuid and contact_email = ${request.contactEmail}`;
    // The same sent again, because the first answer got lost.
    const before = await tx.execute(sql`select id::text as id from zaltyko.camp_signups where ${mine} and submission_id = ${request.submissionId}::uuid`);
    if (before.rows[0]) return { id: (before.rows[0] as { id: string }).id, replayed: true };
    const many = await tx.execute(sql`
      select count(*) filter (where state in ('in', 'waiting'))::int as inside, count(*) filter (where state = 'sent' and created_at > ${now.toISOString()}::timestamptz - interval '1 day')::int as asked
      from zaltyko.camp_signups where ${mine}
    `);
    const { inside, asked } = many.rows[0] as { inside: number; asked: number };
    // The same answer as always, and no email: whoever tries addresses does not learn which ones are in.
    if (inside >= MOST_BY_EMAIL || asked >= MOST_BY_EMAIL) return { id: "", replayed: true };
    const { rows } = await tx.execute(sql`
      insert into zaltyko.camp_signups (organization_id, camp_id, submission_id, state, given_name, birth_year, contact_name, contact_email, contact_phone, ours, privacy_consent_version, privacy_consent_at, key, turn_at, mail)
      values (${row.organizationId}::uuid, ${row.id}::uuid, ${request.submissionId}::uuid, 'sent', ${request.athleteGivenName}, ${request.athleteBirthYear}, ${request.contactName}, ${request.contactEmail}, ${request.contactPhone},
        ${request.ours}, ${CAMP_CONSENT_VERSION}, ${now.toISOString()}::timestamptz, ${randomBytes(16).toString("hex")}, ${now.toISOString()}::timestamptz, 'prove')
      on conflict (camp_id, submission_id) do nothing returning id::text as id
    `);
    if (!rows[0]) throw changed();
    return { id: (rows[0] as { id: string }).id, replayed: false };
  }));
}

interface Found {
  id: string;
  organizationId: string;
  campId: string;
  state: SignupState;
  name: string;
  paid: boolean;
}
async function findByKey(executor: Executor, key: string): Promise<Found | null> {
  const parsed = signupKeySchema.safeParse(key);
  if (!parsed.success) return null;
  const { rows } = await executor.execute(sql`
    select id::text as id, organization_id::text as "organizationId", camp_id::text as "campId", state, given_name as name, paid_on is not null as paid
    from zaltyko.camp_signups where key = ${parsed.data} and given_name is not null
  `);
  return (rows[0] as unknown as Found | undefined) ?? null;
}

/** The page of a place. It only reads: a mail reader that opens the link changes nothing. */
export async function readPlace(key: string, now = new Date()): Promise<PlaceView | null> {
  if (!(await areCampsOffered())) return null;
  return withoutPersonalData("Leer una plaza", async () => {
    const found = await findByKey(db, key);
    const row = found && (await readCampRow(db, sql`camp.organization_id = ${found.organizationId}::uuid and camp.id = ${found.campId}::uuid`));
    return found && row ? { key: key.trim().toLowerCase(), name: found.name, state: found.state, paid: found.paid, camp: publicCamp(row, now) } : null;
  });
}

/** What the family decides from its page. Returns who has an email to get: whoever takes the place that it leaves. */
export async function actOnPlace(key: string, action: SignupAction, now = new Date()): Promise<{ state: SignupState; tell: string[] }> {
  if (!(await areCampsOffered())) throw campsOff();
  return withoutPersonalData("Cambiar una plaza", async () => {
    const known = await findByKey(db, key);
    if (!known) throw gone();
    return db.transaction(async (tx) => {
      const row = await lockCamp(tx, known.organizationId, known.campId);
      const found = await findByKey(tx, key);
      if (!row || !found) throw gone();
      if (isClosed(row, now)) throw closed();
      if (action === "confirm" ? found.state !== "sent" : !["sent", "in", "waiting"].includes(found.state)) throw changed();
      const state: SignupState = action === "leave" ? "out" : row.inside < row.places && !row.waiting ? "in" : "waiting";
      await tx.execute(sql`
        update zaltyko.camp_signups set state = ${state}, mail = null, turn_at = case when ${action} = 'confirm' then ${now.toISOString()}::timestamptz else turn_at end, version = version + 1, updated_at = now()
        where id = ${found.id}::uuid
      `);
      return { state, tell: found.state === "in" && state === "out" ? await fillPlaces(tx, row.organizationId, row.id) : [] };
    });
  });
}
