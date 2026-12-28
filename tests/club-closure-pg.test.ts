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
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  stripe: {} as Record<string, Record<string, ReturnType<typeof vi.fn>>>,
  sessions: {} as Record<"retrieve" | "expire", ReturnType<typeof vi.fn>>,
  send: vi.fn(),
  erase: vi.fn(),
  /** Something that happens right before a question to the database. */
  before: null as null | ((query: string) => Promise<void> | void),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/db", async (original) => {
  const real = await original<typeof import("@/db")>();
  const execute = async (query: never) => {
    await mocks.before?.(JSON.stringify(query));
    return real.db.execute(query);
  };
  const transaction = async (work: never) => {
    await mocks.before?.("transaction");
    return real.db.transaction(work);
  };
  const seen: Record<string | symbol, unknown> = { execute, transaction };
  return { ...real, db: new Proxy(real.db, { get: (target, key) => seen[key] ?? Reflect.get(target, key) }) };
});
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
import { recordManualPaymentForCharge } from "@/modules/billing/application/ledger-service";
import { forgetExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { prepareExtraCharges } from "@/modules/extra-charges/application/extra-charges";

import { disposablePgEnabled } from "./helpers/disposable-postgres";
import { family } from "./helpers/family-fixture";
import { addDays, seedAcademy } from "./helpers/group-class-fixture";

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
    await db.execute(sql`drop function if exists zaltyko_domain_private.is_account_needed(uuid)`);
    for (const definition of before) await db.execute(sql.raw(definition));
    await db.execute(sql`drop function if exists zaltyko_domain_private.is_organization_being_erased(uuid)`);
    await db.execute(sql`drop table if exists zaltyko_domain_private.organization_closures`);
    if (lentColumn) await db.execute(sql`alter table zaltyko.organization_saas_checkout_operations drop column extra_location_quantity`);
  });
  beforeEach(() => {
    mocks.before = null;
    mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
    mocks.erase.mockReset().mockResolvedValue(undefined);
    mocks.stripe.subscriptions = {
      update: vi.fn().mockResolvedValue({}),
      retrieve: vi.fn().mockResolvedValue({ status: "active" }),
      cancel: vi.fn().mockResolvedValue({}),
      list: vi.fn().mockResolvedValue({ data: [] }),
    };
    mocks.sessions = { retrieve: vi.fn().mockResolvedValue({ status: "open" }), expire: vi.fn().mockResolvedValue({}) };
    (mocks.stripe as Record<string, unknown>).checkout = { sessions: mocks.sessions };
    mocks.stripe.invoices = { list: vi.fn().mockResolvedValue({ data: [] }), voidInvoice: vi.fn() };
    mocks.stripe.invoiceItems = { list: vi.fn().mockResolvedValue({ data: [] }), del: vi.fn() };
  });

  afterEach(() => vi.useRealTimers());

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

  /** A paid contract that renews, with the events of Stripe that brought it. */
  async function pays({ organizationId }: Club, paidUntil = new Date(Date.now() + 200 * DAY)) {
    const reference = `sub_cic${organizationId.slice(0, 8)}`;
    mocks.stripe.subscriptions.list.mockImplementation(async ({ customer }: { customer: string }) => ({
      data: customer === `cus_cic${organizationId.slice(0, 8)}` ? [{ id: reference, status: "active" }] : [],
    }));
    const events = await db.execute(sql`insert into zaltyko.organization_saas_webhook_events (organization_id, environment, provider_account_reference, provider_event_id, event_type, livemode, signature_verified, payload_sha256, status, processed_at)
      select ${organizationId}::uuid, 'test', 'acct_ciclosure', ${`evt_cic${organizationId.slice(0, 8)}`} || n, 'invoice.paid', false, true, repeat('c', 64), 'processed', now() from generate_series(1, 2) n returning id`);
    await db.execute(sql`insert into zaltyko.organization_saas_webhook_payload_conflicts (webhook_event_id, observed_payload_sha256) values (${String(events.rows[0].id)}::uuid, ${"d".repeat(64)})`);
    await db.execute(sql`insert into zaltyko.organization_saas_customers (organization_id, environment, provider_account_reference, customer_reference, status, creation_idempotency_key, creation_request_hash)
      values (${organizationId}::uuid, 'test', 'acct_ciclosure', ${`cus_cic${organizationId.slice(0, 8)}`}, 'ready', ${`ci-closure-${organizationId}`}, ${"a".repeat(64)})`);
    await db.execute(sql`insert into zaltyko.organization_saas_subscriptions (organization_id, environment, provider_account_reference, customer_reference, subscription_reference, price_reference, plan_code, provider_status, billing_interval, current_period_started_at, current_period_ends_at, last_synced_at)
      values (${organizationId}::uuid, 'test', 'acct_ciclosure', ${`cus_cic${organizationId.slice(0, 8)}`}, ${reference}, 'price_cic', 'starter', 'active', 'year', now() - interval '20 days', ${paidUntil.toISOString()}::timestamptz, now())`);
    return reference;
  }

  const row = ({ organizationId }: { organizationId: string }) =>
    one(sql`select *, erase_on > now() as waiting from zaltyko_domain_private.organization_closures where organization_id = ${organizationId}::uuid`);
  /** As if the 30 days had gone by, also for the mail that was sent about it. */
  const due = async ({ organizationId }: { organizationId: string }) => {
    const { requested_at: asked } = await row({ organizationId });
    const moved = new Date(new Date(String(asked)).getTime() - 31 * DAY).toISOString();
    await db.execute(sql`update zaltyko_domain_private.organization_closures set requested_at = ${moved}::timestamptz, erase_on = erase_on - interval '31 days' where organization_id = ${organizationId}::uuid`);
    await db.execute(sql`update public.email_logs set idempotency_key = replace(idempotency_key, ${new Date(String(asked)).toISOString()}, ${moved}), sent_at = sent_at - interval '31 days' where idempotency_key like ${`email:club-closure:${organizationId}:%`}`);
  };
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
    expect(await runClubClosures()).toEqual({ waiting: 0, erased: 0, unfinished: 0 });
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
      expect({ ...rest, "zaltyko.audit_log": audit - 1 }).toEqual(untouched);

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

    it("tells every owner until they know, and reminds them three days before, once", async () => {
      const ours = await club("CIERRE AVISO");
      const partner = await ours.member("owner");
      const mail = (id: string) => `ci-gc-${id}@example.invalid`;
      mocks.send.mockImplementation(async ({ to }: { to: string }) => {
        if (to === mail(partner.userId)) throw new Error("BREVO_API_ERROR:500");
        return { messageId: "ci", simulated: false };
      });
      await requestClubClosure(ours);
      const got = (subject: string) => mails().filter((sent) => sent.subject === subject).map((sent) => sent.to);
      const asked = `${ours.clubName} se va a cerrar en Zaltyko`;
      const reminder = `En unos días borramos ${ours.clubName}`;
      expect(got(asked).sort()).toEqual([mail(ours.userId), mail(partner.userId)].sort());

      // The next day the mail works again: only who does not know is told.
      mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY });
      await runClubClosures();
      expect(got(asked)).toEqual([mail(partner.userId)]);
      expect(got(reminder)).toEqual([]);
      for (const days of [27, 1]) {
        vi.setSystemTime(Date.now() + days * DAY);
        await runClubClosures();
      }
      expect(got(asked)).toHaveLength(1);
      expect(got(reminder).sort()).toEqual([mail(ours.userId), mail(partner.userId)].sort());
      expect(got(`A alguien de ${ours.clubName} no le llega el aviso`)).toEqual([]);
    });

    it("asks Zaltyko, once, to reach an owner whose mail never goes out, and closes in time", async () => {
      const ours = await club("CIERRE SOCIA");
      const partner = await ours.member("owner");
      mocks.send.mockImplementation(async ({ to }: { to: string }) => {
        if (to.includes(partner.userId)) throw new Error("BREVO_API_ERROR:400");
        return { messageId: "ci", simulated: false };
      });
      await requestClubClosure(ours);
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 10 * DAY });
      const untold = () => mails().filter((mail) => mail.subject === `A alguien de ${ours.clubName} no le llega el aviso`);
      await runClubClosures();
      expect(untold()).toEqual([]);
      for (const days of [18, 1]) {
        vi.setSystemTime(Date.now() + days * DAY);
        await runClubClosures();
      }
      expect(untold()).toHaveLength(1);
      vi.useRealTimers();
      await due(ours);
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
    });

    it("does not erase a club whose direction could not be told", async () => {
      const ours = await club("CIERRE SIN CORREO");
      mocks.send.mockRejectedValue(new Error("BREVO_API_ERROR:500"));
      await requestClubClosure(ours);
      await due(ours);
      await runClubClosures();
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      expect(mails().find((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)?.text).toContain("No se borra hasta entonces");
      // The day it goes out they still have three to download their data or take it back.
      mocks.send.mockReset().mockResolvedValue({ messageId: "ci", simulated: false });
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY });
      await runClubClosures();
      const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
      expect(mails().find((mail) => mail.subject === `${ours.clubName} se va a cerrar en Zaltyko`)?.text).toContain(`A partir del ${day.format(Date.now() + 3 * DAY)} borraremos`);
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      vi.setSystemTime(Date.now() + 3 * DAY);
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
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
      // A coach who accepted an invitation and left: nothing else points to her account.
      const leaver = randomUUID();
      const invited = Boolean((await one(sql`select to_regclass('zaltyko.organization_member_invitations') is not null as there`)).there);
      if (invited) {
        const former = await ours.member("coach");
        await db.execute(sql`insert into auth.users (id, email) values (${leaver}::uuid, ${`ci-antes-${leaver}@example.invalid`})`);
        await db.execute(sql`insert into zaltyko.organization_member_invitations (organization_id, normalized_email, role, status, token_sha256, invited_by_member_id, expires_at, accepted_at, accepted_by_user_id, accepted_member_id, invitee_given_name, invitee_family_name)
          values (${ours.organizationId}::uuid, ${`ci-antes-${leaver}@example.invalid`}, 'coach', 'accepted', ${"f".repeat(64)}, ${ours.owner.memberId}::uuid, now() + interval '7 days', now(), ${leaver}::uuid, ${former.memberId}::uuid, 'Ana', 'Antes')`);
      }
      await db.execute(sql`insert into public.email_logs (to_email, subject, template, status, metadata, tenant_id) values
        (${shared}, 'Aviso', 'family_notice', 'sent', '{}', null), (${onlyOurs}, 'Aviso', 'family_notice', 'sent', '{}', null),
        (${`antigua-${shared}`}, 'Recibo', 'payment_reminder', 'sent', '{}', ${ours.organizationId}::uuid),
        (${ours.mail}, 'Sin avisos', 'habitual_use_preference', 'sent', '{}', null),
        (${`ci-gc-${coach.userId}@example.invalid`}, 'Aviso', 'other', 'sent', '{}', null)`);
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
      expect(left.rows.filter((mail) => mail.to_email === ours.mail).map((mail) => mail.template)).toEqual(["habitual_use_preference", "unsubscribe_confirmation"]);
      expect(left.rows.filter((mail) => mail.to_email === theirs.mail)).toHaveLength(2);
      expect(left.rows.map((mail) => mail.to_email)).toContain(shared);
      expect(left.rows.map((mail) => mail.to_email)).not.toContain(onlyOurs);
      const log = async (to: string) => Number((await one(sql`select count(*)::int as n from public.email_logs where to_email = ${to}`)).n);
      expect(await log(`antigua-${shared}`)).toBe(0);
      expect(await log(`ci-gc-${coach.userId}@example.invalid`)).toBe(1);

      // The owner and the family had nothing else; the coach works in the other club.
      const erasedAccounts = mocks.erase.mock.calls.map(([, input]) => (input as { userId: string }).userId);
      expect(erasedAccounts).toEqual(expect.arrayContaining([ours.userId, ours.familyUser]));
      expect(erasedAccounts).not.toContain(coach.userId);
      if (invited) expect(erasedAccounts).toContain(leaver);

      const done = await row(ours);
      expect(done).toMatchObject({ pending_accounts: [], owner_emails: [], requested_by_user_id: null, evidence: { subscription: { reference } } });
      expect(done.finished_at).not.toBeNull();
      expect(JSON.stringify(done)).not.toContain("@");
      expect(mails().find((mail) => mail.subject === `${ours.clubName}, borrado`)?.text).toContain("devolverle los meses completos");
      const confirmation = mails().find((mail) => mail.to === `ci-gc-${ours.userId}@example.invalid`)!;
      expect(confirmation.subject).toBe(`Hemos borrado ${ours.clubName}`);
      expect((await one(sql`select count(*)::int as n from public.email_logs where to_email = ${confirmation.to}`)).n).toBe(0);

      // Another round finds nothing to do.
      mocks.send.mockClear();
      await runClubClosures();
      expect(mails().filter((mail) => mail.subject.includes(ours.clubName))).toEqual([]);
    });

    it("takes with it what the club charged besides the month, paid or not", async () => {
      const there = async () => Boolean((await one(sql`select to_regclass('zaltyko.extra_charges') is not null as there`)).there);
      const lent = !(await there());
      if (lent) await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261228180000_extra_charges_candidate.sql"), "utf8")));
      // The register of licences hangs from it.
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261229100000_federation_licences_candidate.sql"), "utf8")));
      vi.stubEnv("ZALTYKO_EXTRA_CHARGES_ENABLED", "true");
      vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
      forgetExtraChargesInstalled();
      try {
        const ours = await club("CIERRE CON MATRICULAS");
        const group = await ours.group("Base");
        const girls = [await ours.athlete("Vega"), await ours.athlete("Nora")];
        for (const [index, girl] of girls.entries()) {
          await ours.existingMembership(group, girl);
          await family(ours, [girl], { name: `Madre ${index}`, email: `ci-matricula-${index}-${randomUUID()}@example.invalid`, phone: `+3460033310${index}` });
        }
        await prepareExtraCharges({
          organizationId: ours.organizationId, locationId: null, sites: null, kind: "enrolment", name: "Matrícula 2026-27", cents: 3000, returningCents: null, federationCents: null,
          dueDate: addDays(ours.today, 10), athleteIds: girls, expectedCents: 6000, actor: ours.owner, idempotencyKey: `cierre-${randomUUID()}`,
        });
        const { id } = await one(sql`select charge.id::text as id from zaltyko.charges charge join zaltyko.extra_charges extra on extra.invoice_line_id = charge.invoice_line_id where extra.athlete_id = ${girls[0]!}::uuid`);
        await recordManualPaymentForCharge({ organizationId: ours.organizationId, chargeId: String(id), amountCents: 3000, method: "cash", receivedAt: new Date().toISOString(), idempotencyKey: `cierre-pago-${randomUUID()}`, actor: ours.owner });
        expect(await rows(ours)).toHaveProperty(["zaltyko.extra_charges"], 2);
        await db.execute(sql`insert into zaltyko.federation_licences (organization_id, year, holder, athlete_id, kind, federation_cents) values (${ours.organizationId}::uuid, 2027, 'athlete', ${girls[0]!}::uuid, 'Autonómica', 6000)`);
        await db.execute(sql`insert into zaltyko.federation_licences (organization_id, year, holder, federation_cents) values (${ours.organizationId}::uuid, 2027, 'club', 15000)`);
        expect(await rows(ours)).toHaveProperty(["zaltyko.federation_licences"], 2);
        await requestClubClosure(ours);
        await due(ours);
        await runClubClosures();
        expect(await rows(ours)).toEqual({});
      } finally {
        vi.unstubAllEnvs();
        await db.execute(sql`drop table zaltyko.federation_licences`);
        if (lent) await db.execute(sql`drop table zaltyko.extra_charges`);
        forgetExtraChargesInstalled();
      }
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
      const done = () => mails().filter((mail) => mail.subject === `Hemos borrado ${ours.clubName}`);
      expect(done()).toEqual([]);
      expect(mails().find((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)?.text).toContain("alguna cuenta");

      mocks.erase.mockReset().mockResolvedValue(undefined);
      await runClubClosures();
      expect(mocks.erase.mock.calls.map(([, input]) => (input as { userId: string }).userId)).toContain(ours.familyUser);
      expect((await row(ours)).finished_at).not.toBeNull();
      expect(done()).toHaveLength(1);
    });

    it("does not say that the direction knows when its mail never went out", async () => {
      const ours = await club("CIERRE SIN CONFIRMAR");
      await requestClubClosure(ours);
      await due(ours);
      mocks.send.mockImplementation(async ({ subject }: { subject: string }) => {
        if (subject.startsWith("Hemos borrado")) throw new Error("BREVO_API_ERROR:500");
        return { messageId: "ci", simulated: false };
      });
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
      expect((await row(ours)).finished_at).toBeNull();
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * DAY });
      await runClubClosures();
      expect((await row(ours)).owner_emails).toEqual([]);
      expect(mails().find((mail) => mail.subject === `${ours.clubName}, borrado`)?.text).toContain("no le ha llegado a toda la dirección");
      expect(Number((await one(sql`select count(*)::int as n from public.email_logs where to_email = ${`ci-gc-${ours.userId}@example.invalid`}`)).n)).toBe(0);
    });

    it("also ends what the database had not heard of: an open checkout and a contract paid a minute ago", async () => {
      const ours = await club("CIERRE CHECKOUT");
      const customer = `cus_cic${ours.organizationId.slice(0, 8)}`;
      const customerId = randomUUID();
      await db.execute(sql`insert into zaltyko.organization_saas_customers (id, organization_id, environment, provider_account_reference, customer_reference, status, creation_idempotency_key, creation_request_hash)
        values (${customerId}::uuid, ${ours.organizationId}::uuid, 'test', 'acct_ciclosure', ${customer}, 'ready', ${`ci-closure-${ours.organizationId}`}, ${"a".repeat(64)})`);
      await db.execute(sql`insert into zaltyko.organization_saas_checkout_operations (organization_id, requested_by_member_id, customer_id, environment, provider_account_reference, plan_code, billing_interval, idempotency_key, request_hash, stripe_idempotency_key, status, checkout_session_reference, session_expires_at)
        values (${ours.organizationId}::uuid, ${ours.owner.memberId}::uuid, ${customerId}::uuid, 'test', 'acct_ciclosure', 'starter', 'month', ${`ci-op-${ours.organizationId}`}, ${"b".repeat(64)}, ${`ci-st-${ours.organizationId}`}, 'open', ${`cs_cic${ours.organizationId.slice(0, 8)}`}, now() + interval '1 day')`);
      await requestClubClosure(ours);
      await due(ours);
      mocks.stripe.subscriptions.list.mockImplementation(async (asked: { customer: string }) => ({
        data: asked.customer === customer
          ? [{ id: "sub_just_paid", status: "active" }, { id: "sub_never", status: "incomplete_expired" }, { id: "sub_ended", status: "canceled" }]
          : [],
      }));
      mocks.stripe.subscriptions.retrieve.mockImplementation(async (id: string) => ({ status: id === "sub_ended" ? "canceled" : "active" }));
      await runClubClosures();
      expect(mocks.sessions.expire).toHaveBeenCalledExactlyOnceWith(`cs_cic${ours.organizationId.slice(0, 8)}`);
      expect(mocks.stripe.subscriptions.cancel.mock.calls.map(([asked]) => asked)).toEqual(["sub_just_paid"]);
      // One that ended before may have left something to be paid.
      expect(mocks.stripe.invoices.list.mock.calls.map(([asked]) => (asked as { subscription: string }).subscription)).toEqual(["sub_just_paid", "sub_ended"]);
      expect(mails().find((mail) => mail.subject === `${ours.clubName}, borrado`)?.text).toContain("un contrato en Stripe que Zaltyko no conocía");
      expect((await row(ours)).finished_at).not.toBeNull();
    });

    it("waits for a refund to the club that is not finished", async () => {
      const ours = await club("CIERRE SIN DEVOLVER");
      await requestClubClosure(ours);
      await due(ours);
      await db.execute(sql`insert into zaltyko.audit_log (organization_id, action, target_type, idempotency_key) values (${ours.organizationId}::uuid, 'saas_contract.withdrawn', 'saas_subscription', ${`w-${ours.organizationId}`})`);
      await runClubClosures();
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      expect(mails().find((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)?.text).toContain("una devolución sin terminar");
      await db.execute(sql`insert into zaltyko.audit_log (organization_id, action, target_type, idempotency_key) values (${ours.organizationId}::uuid, 'saas_contract.withdrawal_settled', 'saas_subscription', ${`w-${ours.organizationId}:settled`})`);
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
    });

    it("does not cancel the contract of a club that took it back, and ends it later when Stripe was down", async () => {
      const ours = await club("CIERRE CONTRATO");
      const reference = await pays(ours);
      const mine = () => mocks.stripe.subscriptions.cancel.mock.calls.filter(([asked]) => asked === reference);
      await requestClubClosure(ours);
      await due(ours);
      // Taken back between the moment the round reads its list and the moment it erases.
      let near = false;
      mocks.before = async (query) => {
        // Once it has looked at who was told, the next thing is to erase.
        if (query.includes(`${ours.organizationId}:`) && query.includes("starts_with")) near = true;
        if (!near || query !== "transaction") return;
        mocks.before = null;
        await cancelClubClosure(ours);
      };
      await runClubClosures();
      expect(mocks.before).toBeNull();
      expect(mails().some((mail) => mail.subject.startsWith("Falta algo") && mail.subject.includes(ours.clubName))).toBe(false);
      expect(await rows(ours)).toHaveProperty("zaltyko.athletes");
      expect(mine()).toHaveLength(0);

      await requestClubClosure(ours);
      await due(ours);
      mocks.stripe.subscriptions.list.mockRejectedValue(new Error("stripe is down"));
      await runClubClosures();
      expect(await rows(ours)).toEqual({});
      expect((await row(ours)).finished_at).toBeNull();
      expect(mails().find((mail) => mail.subject === `Falta algo para borrar ${ours.clubName}`)?.text).toContain("queda su contrato en Stripe");
      mocks.stripe.subscriptions.list.mockResolvedValue({ data: [{ id: reference, status: "active" }] });
      await runClubClosures();
      expect(mine()).toHaveLength(1);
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
