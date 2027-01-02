/** The page of a club on a disposable PostgreSQL (ADR-0042): what each one reads, who writes to it, and that the message is kept nowhere. */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mail = vi.hoisted(() => ({ sent: [] as Record<string, unknown>[], works: true, allowed: true }));
vi.mock("@/lib/email/email-service", () => ({ sendEmailWithLogging: async (one: Record<string, unknown>) => (mail.sent.push(one), mail.works) }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<object>()), rateLimit: async () => ({ success: mail.allowed, limit: 1, remaining: 0, reset: 0 }) }));

import { db } from "@/db";
import { areClubPagesAvailable, getOwnClubPage, hideClubPage, listPagesForReview, mayEditClubPage, readClubPage, saveClubPage, writeToClub } from "@/modules/club-page/application/club-page";
import { saveClubPageSchema, type ClubPageInput } from "@/modules/club-page/domain/club-page";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

const candidate = readFileSync(resolve(process.cwd(), "docs/deployment/candidates/20261231210000_club_pages_candidate.sql"), "utf8");
const email0 = (one: Record<string, unknown>) => String(one.to);
const refused = (code: string) => expect.objectContaining({ code });

describe.skipIf(!disposablePgEnabled)("The page of a club on disposable PostgreSQL", () => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });
  const undo: string[] = [];
  beforeAll(async () => {
    assertDisposablePostgres();
    for (const flag of ["CLUB_PAGE", "NEW_UI"]) vi.stubEnv(`ZALTYKO_${flag}_ENABLED`, "true");
    for (const [table, name, all] of [
      ["zaltyko.coach_accounts", "20261224170000_coach_accounts_candidate.sql", "zaltyko.coach_plans, zaltyko.coach_accounts"],
      ["zaltyko.club_checks", "20261224200000_coach_profile_candidate.sql", "zaltyko.coach_profile_entries, zaltyko.club_checks"],
      ["zaltyko.admission_links", "20261110120000_admission_requests_candidate.sql", "zaltyko.admission_requests, zaltyko.admission_links"],
      ["zaltyko.club_pages", "20261231210000_club_pages_candidate.sql", "zaltyko.club_pages"],
    ] as const) {
      if ((await db.execute(sql`select to_regclass(${table}) is not null as there`)).rows[0]!.there) continue;
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), "docs/deployment/candidates", name), "utf8")));
      undo.push(all);
    }
  });
  afterAll(async () => {
    for (const all of undo.reverse()) await db.execute(sql.raw(`drop table ${all}`));
    vi.unstubAllEnvs();
  });
  beforeEach(() => Object.assign(mail, { sent: [], works: true, allowed: true }));

  const club = async (label: string) => {
    const academy = await seedAcademy(label, 1);
    const owner = await academy.member("owner");
    return { organizationId: academy.organizationId, userId: owner.userId };
  };
  const person = async () => {
    const id = randomUUID();
    await db.execute(sql`insert into auth.users (id, email) values (${id}::uuid, ${`ci-page-${id}@example.invalid`})`);
    return id;
  };
  const page = (extra: Partial<ClubPageInput> = {}): ClubPageInput => ({
    revision: 0, city: "Málaga", region: null, about: "Un club de prueba.", website: "https://club.example", instagram: "club_prueba", phone: "612 345 678", email: "club@example.invalid",
    showsPhone: false, showsEmail: false, foundBy: "nobody", writtenBy: "nobody", ...extra,
  });
  const message = { name: "Eva", email: "eva@example.invalid", text: "Hola.\n\n<b>¿Tenéis sitio?</b>" };

  it("is closed to direct clients, cannot be applied twice, and does not exist with the switch off", async () => {
    expect(await areClubPagesAvailable(0)).toBe(true);
    const [reach] = (await db.execute(sql`select bool_or(has_table_privilege(r.rolname, 'zaltyko.club_pages', 'select,insert,update,delete')) as any from pg_roles r where r.rolname in ('anon','authenticated','service_role')`)).rows;
    expect(reach!.any).toBe(false);
    await expect(db.execute(sql.raw(candidate))).rejects.toThrow();
    const mine = await club("FI APAGADA");
    const slug = await saveClubPage(mine, page());
    vi.stubEnv("ZALTYKO_CLUB_PAGE_ENABLED", "false");
    expect(await readClubPage(slug, null)).toBeNull();
    await expect(saveClubPage(mine, page({ revision: 1 }))).rejects.toEqual(refused("NOT_FOUND"));
    await expect(writeToClub(slug, null, message)).rejects.toEqual(refused("NOT_FOUND"));
    vi.stubEnv("ZALTYKO_CLUB_PAGE_ENABLED", "true");
  });

  it("shows the telephone and the email only if the direction says so, and never the id of the club", async () => {
    const mine = await club("FI TELEFONO");
    const slug = await saveClubPage(mine, page());
    const seen = (await readClubPage(slug, null))!;
    expect(seen).toMatchObject({ city: "Málaga", phone: null, email: null, mayWrite: false, writeInside: false, indexed: false });
    for (const secret of ["612", "club@example", mine.organizationId, mine.userId]) expect(JSON.stringify(seen)).not.toContain(secret);
    await saveClubPage(mine, page({ revision: 1, showsPhone: true }));
    expect(await readClubPage(slug, null)).toMatchObject({ phone: "612 345 678", email: null });
    // Two people at once: the second is told.
    await expect(saveClubPage(mine, page({ revision: 1 }))).rejects.toEqual(refused("VERSION_CONFLICT"));
    expect((await getOwnClubPage(mine.organizationId)).revision).toBe(2);
  });

  it("keeps its address when the club changes its name, and two with the same name have two", async () => {
    const [one, two] = [await club("FI IGUAL"), await club("FI IGUAL")];
    const [first, second] = [await saveClubPage(one, page()), await saveClubPage(two, page())];
    expect(first).toBe("ci-group-classes-fi-igual");
    expect(second).toBe("ci-group-classes-fi-igual-malaga");
    await db.execute(sql`update zaltyko.organizations set name='Otro nombre' where id=${one.organizationId}::uuid`);
    expect(await saveClubPage(one, page({ revision: 1 }))).toBe(first);
    expect((await readClubPage(first, null))!.name).toBe("Otro nombre");
    for (const odd of ["", "../x", "UPPER", "a'; drop table x;--", "no-existe-este-club"]) expect(await readClubPage(odd, null)).toBeNull();
  });

  it("is written to by whom it says, by email to its direction, and nothing of the message is kept", async () => {
    const [mine, another, family] = [await club("FI ESCRIBIR"), await club("FI VECINO"), await person()];
    const slug = await saveClubPage(mine, page());
    await expect(writeToClub(slug, another.userId, message)).rejects.toEqual(refused("NOT_FOUND"));
    await saveClubPage(mine, page({ revision: 1, writtenBy: "clubs" }));
    for (const who of [null, family]) {
      expect(await readClubPage(slug, who)).toMatchObject({ mayWrite: false, writeInside: true });
      await expect(writeToClub(slug, who, message)).rejects.toEqual(refused("NOT_FOUND"));
    }
    expect(mail.sent).toEqual([]);
    await writeToClub(slug, another.userId, message);
    await db.execute(sql`insert into zaltyko.coach_accounts (user_id, display_name, country_code, disciplines, terms_version) values (${family}::uuid, 'Eva', 'ES', array['gaf'], '2026-12-24')`);
    await writeToClub(slug, family, message);
    await saveClubPage(mine, page({ revision: 2, writtenBy: "everybody" }));
    await writeToClub(slug, null, message);
    // Three messages, to each one of the direction and to nobody else.
    const direction = (await db.execute(sql`select lower(u.email) as email from auth.users u join zaltyko.organization_members m on m.user_id=u.id
      where m.organization_id=${mine.organizationId}::uuid and m.role='owner' and m.status='active' order by 1`)).rows as { email: string }[];
    expect([...new Set(mail.sent.map(({ to }) => to))].sort()).toEqual(direction.map(({ email }) => email));
    expect(mail.sent).toHaveLength(3 * direction.length);
    expect(mail.sent[0]).toMatchObject({ replyTo: message.email });
    expect(String(mail.sent[0]!.html)).toContain("&lt;b&gt;");
    expect(String(mail.sent[0]!.html)).not.toContain("<b>¿");
    // What the log of emails keeps.
    const { metadata, subject, dedupeKey } = mail.sent[0]!;
    expect(JSON.stringify({ metadata, subject, dedupeKey: String(dedupeKey).replace(email0(mail.sent[0]!), "") })).not.toMatch(/eva|sitio/i);
    mail.allowed = false;
    await expect(writeToClub(slug, null, message)).rejects.toEqual(refused("CAPACITY_FULL"));
    Object.assign(mail, { allowed: true, works: false });
    await expect(writeToClub(slug, null, message)).rejects.toMatchObject({ status: 503 });
  });

  it("offers the trial class only while the club has its link on", async () => {
    const mine = await club("FI PRUEBA");
    const slug = await saveClubPage(mine, page());
    expect((await readClubPage(slug, null))!.trial).toBeNull();
    const token = createHash("sha256").update(slug).digest("hex").slice(0, 32);
    await db.execute(sql`insert into zaltyko.admission_links (organization_id, token, enabled, created_by_member_id)
      select ${mine.organizationId}::uuid, ${token}, true, id from zaltyko.organization_members where organization_id=${mine.organizationId}::uuid limit 1`);
    expect((await readClubPage(slug, null))!.trial).toBe(`/solicitar-prueba/${token}`);
    await db.execute(sql`update zaltyko.admission_links set enabled=false where organization_id=${mine.organizationId}::uuid`);
    expect((await readClubPage(slug, null))!.trial).toBeNull();
  });

  it("is on search engines only if everybody finds it and Zaltyko has checked the club; taken away, nobody reads it", async () => {
    const mine = await club("FI GOOGLE");
    const slug = await saveClubPage(mine, page({ foundBy: "everybody" }));
    expect((await readClubPage(slug, null))!.indexed).toBe(false);
    await db.execute(sql`insert into zaltyko.club_checks (organization_id, checked_name) values (${mine.organizationId}::uuid, 'CI group classes FI GOOGLE')`);
    expect((await readClubPage(slug, null))!.indexed).toBe(true);
    await hideClubPage(mine.organizationId, true);
    expect(await readClubPage(slug, mine.userId)).toBeNull();
    // Saving it again does not bring it back.
    await saveClubPage(mine, page({ revision: 1 }));
    expect(await readClubPage(slug, null)).toBeNull();
    expect((await getOwnClubPage(mine.organizationId)).hidden).toBe(true);
    expect((await listPagesForReview()).find(({ id }) => id === mine.organizationId)).toMatchObject({ hidden: true, checked: true });
    await hideClubPage(mine.organizationId, false);
    expect(await readClubPage(slug, null)).not.toBeNull();
    await db.execute(sql`update zaltyko.organizations set status='suspended' where id=${mine.organizationId}::uuid`).catch(() => undefined);
    const [{ status }] = (await db.execute(sql`select status::text from zaltyko.organizations where id=${mine.organizationId}::uuid`)).rows as { status: string }[];
    if (!["trial", "active"].includes(status!)) expect(await readClubPage(slug, null)).toBeNull();
  });

  it("only the direction and the office with every site write it", () => {
    const who = (role: string, locationScopeMode: string) => mayEditClubPage({ member: { role, locationScopeMode } } as never);
    expect([who("owner", "all"), who("admin", "all"), who("admin", "selected"), who("manager", "all"), who("coach", "all")]).toEqual([true, true, false, false, false]);
  });

  it("the form cleans what is written, and the database takes the same", async () => {
    const organizationId = randomUUID();
    const read = (extra: object) => saveClubPageSchema.safeParse({ organizationId, ...page(), ...extra });
    expect(read({ website: "http://tuclub.com", instagram: "https://www.instagram.com/tu.club/?x=1" }).data).toMatchObject({ website: "https://tuclub.com", instagram: "tu.club" });
    for (const website of ["javascript:alert(1)", "tuclub", "https://a:b@tuclub.com", "tuclub.com:8080"]) expect(read({ website }).success, website).toBe(false);
    for (const wrong of [{ instagram: "tu club" }, { phone: "llámame" }, { email: "a@b" }, { city: "  " }, { about: "x".repeat(401) }, { phone: "", showsPhone: true }, { organization: 1 }]) expect(read(wrong).success, JSON.stringify(wrong)).toBe(false);
    expect(read({ website: "", instagram: "", phone: "", email: "", about: " " }).data).toMatchObject({ website: null, instagram: null, phone: null, email: null, about: null });
  });
});
