/**
 * Closing a club, on a disposable PostgreSQL with the real keys, triggers and
 * histories. The candidate is applied here and taken away at the end. Stripe,
 * the mail and the accounts are not real: what is checked is what is asked of
 * them. Account erasure has its own suite (account-erasure-pg.test.ts).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  stripe: {} as Record<string, Record<string, ReturnType<typeof vi.fn>>>,
  send: vi.fn(),
  erase: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/brevo", () => ({ sendEmail: mocks.send }));
vi.mock("@/modules/saas-billing/application/saas-billing-config", () => ({
  getSaasStripeConfig: () => ({ environment: "test", providerAccountReference: "acct_ciclosure" }),
  createSaasStripeClient: () => mocks.stripe,
}));
vi.mock("@/modules/data-rights/application/account-erasure", async (original) => ({
  ...(await original<typeof import("@/modules/data-rights/application/account-erasure")>()),
  eraseUserAccount: mocks.erase,
}));

import { db } from "@/db";
import { AccountErasureError } from "@/modules/data-rights/application/account-erasure";
import { cancelClubClosure, getClubClosure, requestClubClosure, runClubClosures } from "@/modules/data-rights/application/club-closure";

import { disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const DAY = 86_400_000;
const CANDIDATE = readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261228120000_club_closure_candidate.sql"), "utf8");
const HISTORIES = [
  "zaltyko_domain_private.reject_audit_mutation()",
  "zaltyko_domain_private.reject_insight_history_mutation()",
  "zaltyko.reject_entitlement_history_mutation()",
  "zaltyko_domain_private.prevent_invoice_line_enrollment_mutation()",
];
const one = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows[0] as Record<string, never>;

describe.skipIf(!disposablePgEnabled)("closing a club", () => {
  let before: string[] = [];
  let lentColumn = false;

  beforeAll(async () => {
    before = [];
    for (const name of HISTORIES) before.push(String((await one(sql`select pg_get_functiondef(${name}::regprocedure) as def`)).def));
    lentColumn = !(await one(sql`select exists (select 1 from information_schema.columns where table_schema = 'zaltyko'
      and table_name = 'organization_saas_checkout_operations' and column_name = 'extra_location_quantity') as there`)).there;
    if (lentColumn) await db.execute(sql`alter table zaltyko.organization_saas_checkout_operations add column extra_location_quantity integer not null default 0`);
  });
  afterAll(async () => {
    await db.execute(sql`drop function if exists zaltyko_domain_private.erase_closed_organization(uuid)`);
    for (const definition of before) await db.execute(sql.raw(definition));
    await db.execute(sql`drop function if exists zaltyko_domain_private.is_organization_being_erased(uuid)`);
    await db.execute(sql`drop table if exists zaltyko_domain_private.organization_closures`);
    if (lentColumn) await db.execute(sql`alter table zaltyko.organization_saas_checkout_operations drop column extra_location_quantity`);
  });
  beforeEach(() => {
    mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
    mocks.erase.mockReset().mockResolvedValue(undefined);
    mocks.stripe.subscriptions = {
      update: vi.fn().mockResolvedValue({}),
      retrieve: vi.fn().mockResolvedValue({ status: "active" }),
      cancel: vi.fn().mockResolvedValue({}),
    };
    mocks.stripe.invoices = { list: vi.fn().mockResolvedValue({ data: [] }), voidInvoice: vi.fn() };
    mocks.stripe.invoiceItems = { list: vi.fn().mockResolvedValue({ data: [] }), del: vi.fn() };
  });

  /** A club with gymnasts, a class, fees, a family with its own access and the mail that was sent to it. */
  async function club(name: string) {
    const seeded = await seedAcademy(name);
    const { organizationId, owner } = seeded;
    const group = await seeded.group("Iniciación");
    const template = await seeded.classTemplate("Lunes");
    await seeded.link(group, template);
    const athlete = await seeded.athlete("Ana");
    await seeded.existingMembership(group, athlete);
    await seeded.pricedEnrollment(athlete, template);
    const familyUser = randomUUID();
    const mail = `ci-familia-${familyUser}@example.invalid`;
    const person = randomUUID();
    const guardian = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${familyUser}::uuid, ${mail})`);
    await db.execute(sql`insert into zaltyko.people (id, organization_id, given_name, family_name) values (${person}::uuid, ${organizationId}::uuid, 'Eva', 'Prueba')`);
    await db.execute(sql`insert into zaltyko.guardians (id, organization_id, person_id, auth_user_id) values (${guardian}::uuid, ${organizationId}::uuid, ${person}::uuid, ${familyUser}::uuid)`);
    await db.execute(sql`insert into public.email_logs (to_email, subject, template, status, metadata) values
      (${mail}, 'Aviso', 'family_notice', 'sent', '{}'), (${mail}, 'Baja', 'unsubscribe_confirmation', 'sent', '{}')`);
    await db.execute(sql`insert into zaltyko.audit_log (organization_id, actor_user_id, action, target_type) values (${organizationId}::uuid, ${owner.userId}::uuid, 'ci.something', 'organization')`);
    const { name: clubName } = await one(sql`select name from zaltyko.organizations where id = ${organizationId}::uuid`);
    return { ...seeded, userId: owner.userId, clubName: String(clubName), familyUser, mail };
  }
  type Club = Awaited<ReturnType<typeof club>>;

  /** A paid contract that renews. */
  async function pays({ organizationId }: Club, paidUntil = new Date(Date.now() + 200 * DAY)) {
    const reference = `sub_cic${organizationId.slice(0, 8)}`;
    await db.execute(sql`insert into zaltyko.organization_saas_customers (organization_id, environment, provider_account_reference, customer_reference, status, creation_idempotency_key, creation_request_hash)
      values (${organizationId}::uuid, 'test', 'acct_ciclosure', ${`cus_cic${organizationId.slice(0, 8)}`}, 'ready', ${`ci-closure-${organizationId}`}, ${"a".repeat(64)})`);
    await db.execute(sql`insert into zaltyko.organization_saas_subscriptions (organization_id, environment, provider_account_reference, customer_reference, subscription_reference, price_reference, plan_code, provider_status, billing_interval, current_period_started_at, current_period_ends_at, last_synced_at)
      values (${organizationId}::uuid, 'test', 'acct_ciclosure', ${`cus_cic${organizationId.slice(0, 8)}`}, ${reference}, 'price_cic', 'starter', 'active', 'year', now() - interval '20 days', ${paidUntil.toISOString()}::timestamptz, now())`);
    return reference;
  }

  const row = ({ organizationId }: { organizationId: string }) =>
    one(sql`select *, erase_on > now() as waiting from zaltyko_domain_private.organization_closures where organization_id = ${organizationId}::uuid`);
  /** As if the 30 days had gone by. */
  const due = ({ organizationId }: { organizationId: string }) =>
    db.execute(sql`update zaltyko_domain_private.organization_closures set requested_at = requested_at - interval '31 days', erase_on = erase_on - interval '31 days' where organization_id = ${organizationId}::uuid`);
  const mails = () => mocks.send.mock.calls.map(([mail]) => mail as { to: string; subject: string; text: string });
  /** Rows of the club in every table that has any, by table. */
  async function rows({ organizationId }: { organizationId: string }) {
    const tables = await db.execute(sql`select c.oid::regclass::text as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped where n.nspname in ('zaltyko', 'public') and c.relkind = 'r'`);
    const found: Record<string, number> = {};
    for (const { t } of tables.rows as { t: string }[]) {
      const { n } = await one(sql`select count(*)::int as n from ${sql.raw(t)} where organization_id = ${organizationId}::uuid`);
      if (Number(n) > 0) found[t] = Number(n);
    }
    return found;
  }

  it("offers nothing and erases nothing until the database is ready", async () => {
    const ours = await club("CIERRE SIN BASE");
    expect(await getClubClosure(ours)).toBeNull();
    await expect(requestClubClosure(ours)).rejects.toMatchObject({ status: 503 });
    expect(await runClubClosures()).toEqual({ reminded: 0, erased: 0, unfinished: 0 });
    expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
  });

  describe("with the candidate", () => {
    beforeAll(async () => {
      await db.execute(sql.raw(CANDIDATE));
      await db.execute(sql.raw(CANDIDATE)); // It can be repeated.
    });

    it("asks, tells every owner and Zaltyko, stops the renewal, and touches nothing", async () => {
      const ours = await club("CIERRE PEDIDO");
      const reference = await pays(ours);
      const partner = await ours.member("owner");
      const untouched = await rows(ours);
      const at = new Date();

      expect(await getClubClosure(ours)).toEqual({ clubName: ours.clubName, closure: null, renews: true });
      const asked = await requestClubClosure({ ...ours, clubName: `  ${ours.clubName.toLowerCase()} `, at });

      expect(asked.closure).toEqual({ requestedAt: at.toISOString(), eraseOn: new Date(at.getTime() + 30 * DAY).toISOString() });
      expect(mocks.stripe.subscriptions.update).toHaveBeenCalledExactlyOnceWith(reference, { cancel_at_period_end: true });
      expect(mocks.stripe.subscriptions.cancel).not.toHaveBeenCalled();
      const [alert, ...told] = mails().sort((a, b) => Number(a.subject.includes("va a cerrar")) - Number(b.subject.includes("va a cerrar")));
      expect(told.map((mail) => mail.to).sort()).toEqual([ours.userId, partner.userId].map((id) => `ci-gc-${id}@example.invalid`).sort());
      expect(told[0].text).toContain("No cerrar el club");
      expect(alert.text).toContain("devolverle los meses completos");
      const { "zaltyko.audit_log": audit, ...rest } = await rows(ours);
      expect(rest).toEqual((({ "zaltyko.audit_log": _, ...others }) => others)(untouched));
      expect(audit).toBe(untouched["zaltyko.audit_log"] + 1);

      // Asking again changes neither the date nor who has been told.
      expect((await requestClubClosure({ ...ours, at: new Date(at.getTime() + DAY) })).closure).toEqual(asked.closure);
      expect(mocks.send).toHaveBeenCalledTimes(3);
    });

    it("needs the name of this club, and somebody who owns it", async () => {
      const ours = await club("CIERRE AJENO");
      const theirs = await club("CIERRE OTRO");
      const admin = await ours.member("admin");
      await expect(requestClubClosure({ ...ours, clubName: theirs.clubName })).rejects.toMatchObject({ status: 422 });
      await expect(requestClubClosure({ ...ours, userId: admin.userId })).rejects.toMatchObject({ status: 403 });
      await expect(requestClubClosure({ ...ours, userId: theirs.userId })).rejects.toMatchObject({ status: 404 });
      expect(await row(ours)).toBeUndefined();
      expect(mocks.send).not.toHaveBeenCalled();
    });

    it("closes nothing when the renewal cannot be stopped", async () => {
      const ours = await club("CIERRE SIN STRIPE");
      await pays(ours);
      mocks.stripe.subscriptions.update.mockRejectedValue(new Error("stripe is down"));
      await expect(requestClubClosure(ours)).rejects.toMatchObject({ status: 503 });
      expect(await row(ours)).toBeUndefined();
    });

    it("can be taken back until the last moment, also after the day", async () => {
      const ours = await club("CIERRE DESHECHO");
      await requestClubClosure(ours);
      await due(ours);
      expect((await cancelClubClosure(ours)).closure).toBeNull();
      expect(mails().map((mail) => mail.subject)).toContain(`${ours.clubName} ya no se cierra`);
      await runClubClosures();
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      // And asked again later.
      expect((await requestClubClosure(ours)).closure).not.toBeNull();
    });

    it("the database keeps the 30 days and the histories by itself", async () => {
      const ours = await club("CIERRE CANDADOS");
      const id = ours.organizationId;
      await expect(db.execute(sql`insert into zaltyko_domain_private.organization_closures (organization_id, club_name, erase_on) values (${id}::uuid, 'X', now() + interval '29 days')`)).rejects.toThrow();
      const erase = () => db.execute(sql`select zaltyko_domain_private.erase_closed_organization(${id}::uuid)`);
      await expect(erase()).rejects.toThrow();
      await requestClubClosure(ours);
      await expect(erase()).rejects.toThrow();
      await due(ours);
      // Not even now may anybody delete the history by hand.
      await expect(db.execute(sql`delete from zaltyko.audit_log where organization_id = ${id}::uuid`)).rejects.toThrow();
      await expect(db.execute(sql`delete from zaltyko.organization_entitlement_changes where organization_id = ${id}::uuid`)).rejects.toThrow();
      await db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('zaltyko.erasing_organization', ${id}, true)`);
        const other = await club("CIERRE CANDADOS OTRO");
        await expect(tx.transaction((inner) => inner.execute(sql`delete from zaltyko.audit_log where organization_id = ${other.organizationId}::uuid`))).rejects.toThrow();
      });
      expect(await rows(ours)).toHaveProperty("zaltyko.audit_log");
    });

    it("reminds three days before, once", async () => {
      const ours = await club("CIERRE AVISO");
      await requestClubClosure(ours);
      mocks.send.mockClear();
      const reminders = () => mails().filter((mail) => mail.subject === `En unos días borramos ${ours.clubName}`);
      await runClubClosures(new Date(Date.now() + 20 * DAY));
      expect(reminders()).toHaveLength(0);
      await runClubClosures(new Date(Date.now() + 28 * DAY));
      await runClubClosures(new Date(Date.now() + 29 * DAY));
      expect(reminders()).toHaveLength(1);
    });

    it("erases the whole club, its mail and the accounts that belonged to nothing else, and only that", async () => {
      const ours = await club("CIERRE ENTERO");
      const theirs = await club("CIERRE VECINO");
      const reference = await pays(ours);
      // A coach of both, and a family of ours who also writes to the other club.
      const coach = await ours.member("coach");
      await db.execute(sql`insert into zaltyko.organization_members (organization_id, user_id, role, status, location_scope_mode) values (${theirs.organizationId}::uuid, ${coach.userId}::uuid, 'coach', 'active', 'all')`);
      const shared = `ci-compartida-${randomUUID()}@example.invalid`;
      for (const { organizationId } of [ours, theirs]) {
        await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value)
          select organization_id, id, 'email', ${shared}, ${shared} from zaltyko.guardians where organization_id = ${organizationId}::uuid`);
      }
      const onlyOurs = `ci-solo-${randomUUID()}@example.invalid`;
      await db.execute(sql`insert into zaltyko.guardian_contacts (organization_id, guardian_id, kind, value, normalized_value)
        select organization_id, id, 'email', ${onlyOurs.toUpperCase()}, ${onlyOurs} from zaltyko.guardians where organization_id = ${ours.organizationId}::uuid`);
      await db.execute(sql`insert into public.email_logs (to_email, subject, template, status, metadata) values
        (${shared}, 'Aviso', 'family_notice', 'sent', '{}'), (${onlyOurs}, 'Aviso', 'family_notice', 'sent', '{}')`);
      await requestClubClosure(ours);
      await due(ours);
      const neighbour = await rows(theirs);
      const { erased_at: never } = await row(ours);
      expect(never).toBeNull();
      mocks.send.mockClear();

      const summary = await runClubClosures();
      expect(summary.erased).toBeGreaterThanOrEqual(1);

      expect(await rows(ours)).toEqual({});
      expect((await one(sql`select count(*)::int as n from zaltyko.organizations where id = ${ours.organizationId}::uuid`)).n).toBe(0);
      expect(await rows(theirs)).toEqual(neighbour);
      expect(mocks.stripe.subscriptions.cancel).toHaveBeenCalledWith(reference, expect.objectContaining({ invoice_now: false, prorate: false }), expect.anything());

      // The family's mail is gone; that she wants no news, and the mail of the other club, stay.
      const left = await db.execute(sql`select to_email, template from public.email_logs where to_email in (${ours.mail}, ${theirs.mail}, ${shared}, ${onlyOurs}) order by to_email, template`);
      expect(left.rows.filter((mail) => mail.to_email === ours.mail).map((mail) => mail.template)).toEqual(["unsubscribe_confirmation"]);
      expect(left.rows.filter((mail) => mail.to_email === theirs.mail)).toHaveLength(2);
      expect(left.rows.map((mail) => mail.to_email)).toContain(shared);
      expect(left.rows.map((mail) => mail.to_email)).not.toContain(onlyOurs);

      // The owner and the family had nothing else; the coach works in the other club.
      const erasedAccounts = mocks.erase.mock.calls.map(([, input]) => (input as { userId: string }).userId);
      expect(erasedAccounts).toEqual(expect.arrayContaining([ours.userId, ours.familyUser]));
      expect(erasedAccounts).not.toContain(coach.userId);

      const done = await row(ours);
      expect(done).toMatchObject({ pending_accounts: [], owner_emails: [], requested_by_user_id: null, evidence: { subscription: { reference } } });
      expect(done.finished_at).not.toBeNull();
      expect(JSON.stringify(done)).not.toContain("@");
      const confirmation = mails().find((mail) => mail.to === `ci-gc-${ours.userId}@example.invalid`)!;
      expect(confirmation.subject).toBe(`Hemos borrado ${ours.clubName}`);
      expect((await one(sql`select count(*)::int as n from public.email_logs where to_email = ${confirmation.to}`)).n).toBe(0);

      // Another round finds nothing to do.
      mocks.send.mockClear();
      await runClubClosures();
      expect(mails().filter((mail) => mail.subject.includes(ours.clubName))).toEqual([]);
    });

    it("finishes another day what was left, and keeps an account that something else needs", async () => {
      const ours = await club("CIERRE A MEDIAS");
      await requestClubClosure(ours);
      await due(ours);
      mocks.erase.mockImplementation(async (_deps, input: { userId: string }) => {
        if (input.userId === ours.familyUser) throw new AccountErasureError("ACCOUNT_ERASURE_AUTH_FAILED", "auth is down", 502);
        throw new AccountErasureError("ACCOUNT_ERASURE_BLOCKED_REFERENCE", "needed", 409);
      });
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
      expect(await row(ours)).toMatchObject({ pending_accounts: [ours.familyUser], finished_at: null });

      mocks.erase.mockReset().mockResolvedValue(undefined);
      await runClubClosures();
      expect(mocks.erase.mock.calls.map(([, input]) => (input as { userId: string }).userId)).toContain(ours.familyUser);
      expect((await row(ours)).finished_at).not.toBeNull();
    });

    it("leaves everything as it was, and says so, when something cannot be erased", async () => {
      const ours = await club("CIERRE BLOQUEADO");
      const other = await club("CIERRE BLOQUEADO DESPUES");
      for (const one of [ours, other]) {
        await requestClubClosure(one);
        await due(one);
      }
      const whole = await rows(ours);
      // A table added one day without a key to the club: nobody thought of it.
      await db.execute(sql`create table zaltyko.ci_forgotten (organization_id uuid)`);
      await db.execute(sql`insert into zaltyko.ci_forgotten values (${ours.organizationId}::uuid)`);
      // And one with it, which the erasure finds by itself.
      await db.execute(sql`create table zaltyko.ci_later (organization_id uuid not null references zaltyko.organizations(id), athlete_id uuid not null references zaltyko.athletes(id) on delete restrict)`);
      await db.execute(sql`insert into zaltyko.ci_later select organization_id, id from zaltyko.athletes where organization_id = ${other.organizationId}::uuid`);
      try {
        await runClubClosures();
        expect(await rows(ours)).toEqual({ ...whole, "zaltyko.ci_forgotten": 1 });
        expect(await row(ours)).toMatchObject({ erased_at: null });
        expect(mails().filter((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)).toHaveLength(1);
        expect(await rows(other)).toEqual({});
      } finally {
        await db.execute(sql`drop table zaltyko.ci_forgotten, zaltyko.ci_later`);
      }
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
    });

    it("waits for a person when the club charged its families through Stripe", async () => {
      const ours = await club("CIERRE CON COBROS");
      await requestClubClosure(ours);
      await due(ours);
      await db.execute(sql`insert into zaltyko.organization_payment_provider_accounts (organization_id, environment, provider_account_reference) values (${ours.organizationId}::uuid, 'test', ${`acct_ci${ours.organizationId.slice(0, 8)}`})`);
      await runClubClosures();
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      expect(mails().find((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)?.text).toContain("Pídeselo a Claude");
      await cancelClubClosure(ours);
    });
  });
});
