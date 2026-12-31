import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { notSuspended } from "@/lib/authz/not-suspended";
import { escapeHtml } from "@/lib/email/escape-html";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { emailFrame, note, paragraph } from "@/lib/email/frame";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { isAdmissionStorageAvailable } from "@/modules/admissions/application/admission-storage";
import { trialRequestShareUrl } from "@/modules/admissions/domain/trial-request";
import { areTablesExact, rows } from "@/modules/coach-account/application/coach-account";
import { DISCIPLINES } from "@/modules/club-events/domain/competition";
import { COUNTRY_OPTIONS } from "@/modules/organizations/domain/country-catalog";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { clubPlanDisciplines } from "@/modules/session-plans/application/club-disciplines";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";

import { isClubPageFlagOn, slugOf, type ClubPageInput, type ClubPageView, type OwnClubPage, type Whom } from "../domain/club-page";

/**
 * The page of a club (ADR-0042). It needs the flag and docs/deployment/candidates/20261231210000_club_pages_candidate.sql; without both there is no
 * page. What somebody else reads is built in `readClubPage` and nowhere else.
 */
export const CLUB_PAGES_TABLES = {
  club_pages: [
    "about", "city", "created_at", "email", "found_by", "hidden_at", "instagram", "organization_id", "phone", "region", "revision", "shows_email", "shows_phone", "slug",
    "updated_at", "website", "written_by",
  ],
} as const;

let known: { available: boolean; until: number } | null = null;
export async function areClubPagesAvailable(ttlMs = 30_000): Promise<boolean> {
  if (!isClubPageFlagOn()) return false;
  if (known && known.until > Date.now()) return known.available;
  try {
    known = { available: await areTablesExact(db, CLUB_PAGES_TABLES), until: Date.now() + ttlMs };
    return known.available;
  } catch (error) {
    logger.error("club_pages.availability_failed", error instanceof Error ? error : undefined);
    return false;
  }
}

const notFound = () => new OperationalError("NOT_FOUND", "No encontramos ese club.", 404);
/** The direction and the office, with every site: the page speaks for all of them. */
export const mayEditClubPage = ({ member }: Pick<OwnerScope, "member">) => ["owner", "admin"].includes(member.role) && member.locationScopeMode === "all";

const EMPTY: Omit<OwnClubPage, "city"> = {
  slug: null, hidden: false, revision: 0, region: null, about: null, website: null, instagram: null, phone: null, email: null, showsPhone: false, showsEmail: false, foundBy: "nobody", writtenBy: "nobody",
};

export async function getOwnClubPage(organizationId: string): Promise<OwnClubPage> {
  const [page] = await rows<OwnClubPage>(
    db,
    sql`select slug, city, region, about, website, instagram, phone, email, shows_phone as "showsPhone", shows_email as "showsEmail", found_by as "foundBy", written_by as "writtenBy",
        revision, hidden_at is not null as hidden from zaltyko.club_pages where organization_id=${organizationId}::uuid`
  );
  return page ?? { ...EMPTY, city: "" };
}

export async function saveClubPage(actor: { userId: string; organizationId: string }, { revision, ...page }: ClubPageInput): Promise<string> {
  if (!(await areClubPagesAvailable())) throw notFound();
  return db.transaction(async (tx) => {
    const [club] = await rows<{ name: string }>(tx, sql`select name from zaltyko.organizations where id=${actor.organizationId}::uuid and status in ('trial','active') for no key update`);
    if (!club) throw notFound();
    const [now] = await rows<{ slug: string; revision: number }>(tx, sql`select slug, revision from zaltyko.club_pages where organization_id=${actor.organizationId}::uuid`);
    if ((now?.revision ?? 0) !== revision) throw new OperationalError("VERSION_CONFLICT", "Ha cambiado mientras la mirabas. Recarga la página y vuelve a mirarla.", 409);
    const slug = now?.slug ?? (await freeSlug(tx, club.name, page.city));
    await rows(
      tx,
      sql`insert into zaltyko.club_pages (organization_id, slug, city, region, about, website, instagram, phone, email, shows_phone, shows_email, found_by, written_by)
        values (${actor.organizationId}::uuid, ${slug}, ${page.city}, ${page.region}, ${page.about}, ${page.website}, ${page.instagram}, ${page.phone}, ${page.email},
          ${page.showsPhone}, ${page.showsEmail}, ${page.foundBy}, ${page.writtenBy})
        on conflict (organization_id) do update set city=excluded.city, region=excluded.region, about=excluded.about, website=excluded.website, instagram=excluded.instagram,
          phone=excluded.phone, email=excluded.email, shows_phone=excluded.shows_phone, shows_email=excluded.shows_email, found_by=excluded.found_by, written_by=excluded.written_by,
          revision=club_pages.revision+1, updated_at=clock_timestamp()`
    );
    await appendAuditEntry(tx, {
      organizationId: actor.organizationId,
      locationId: null,
      actorUserId: actor.userId,
      action: "club_page.saved",
      targetType: "club_page",
      targetId: actor.organizationId,
      idempotencyKey: `club_page.saved:${randomUUID()}`,
      metadata: { foundBy: page.foundBy, writtenBy: page.writtenBy, showsPhone: page.showsPhone, showsEmail: page.showsEmail },
    });
    return slug;
  });
}

/** Its name; then with its city; then with a number. */
async function freeSlug(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], name: string, city: string): Promise<string> {
  const base = slugOf(name).length >= 3 ? slugOf(name) : `club-${slugOf(name) || "de-gimnasia"}`;
  const withCity = slugOf(`${base} ${city}`);
  for (const slug of [base, withCity, ...Array.from({ length: 20 }, (_, at) => `${withCity}-${at + 2}`), `${base}-${randomUUID().slice(0, 8)}`]) {
    const [taken] = await rows(tx, sql`select 1 from zaltyko.club_pages where slug=${slug}`);
    if (!taken) return slug;
  }
  return `club-${randomUUID().slice(0, 12)}`;
}

/** A club, a place in the team of one, or the account of a coach. */
async function isInside(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const [her] = await rows<{ inside: boolean }>(
    db,
    sql`select exists (select 1 from zaltyko.organization_members m join zaltyko.organizations g on g.id=m.organization_id and g.status in ('trial','active')
        where m.user_id=${userId}::uuid and m.status='active' and m.role in ('owner','admin','manager','coach') and ${notSuspended(sql`${userId}::uuid`)}) as inside`
  );
  if (her?.inside) return true;
  // The accounts of coaches came with another candidate.
  const [there] = await rows<{ coaches: boolean }>(db, sql`select to_regclass('zaltyko.coach_accounts') is not null as coaches`);
  return there!.coaches && (await rows(db, sql`select 1 from zaltyko.coach_accounts where user_id=${userId}::uuid and suspended_at is null and ${notSuspended(sql`${userId}::uuid`)}`)).length > 0;
}
const reaches = (whom: Whom, inside: boolean) => whom === "everybody" || (whom === "clubs" && inside);

interface Found {
  organization_id: string; slug: string; name: string; country: string | null; city: string; region: string | null; about: string | null; website: string | null; instagram: string | null;
  phone: string | null; email: string | null; shows_phone: boolean; shows_email: boolean; found_by: Whom; written_by: Whom; checked: boolean;
}
async function find(slug: string): Promise<Found | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug) || !(await areClubPagesAvailable())) return null;
  const [page] = await rows<Found>(
    db,
    sql`select p.organization_id::text, p.slug, o.name, upper(o.country_code) as country, p.city, p.region, p.about, p.website, p.instagram, p.phone, p.email, p.shows_phone, p.shows_email,
        p.found_by, p.written_by, exists (select 1 from zaltyko.club_checks k where k.organization_id=o.id and k.checked_name=o.name) as checked
      from zaltyko.club_pages p join zaltyko.organizations o on o.id=p.organization_id and o.status in ('trial','active') where p.slug=${slug} and p.hidden_at is null`
  );
  return page ?? null;
}

/** For whoever has its address. «Nobody finds me» is still read here: it only is on no list nor search engine. */
export async function readClubPage(slug: string, userId: string | null): Promise<ClubPageView | null> {
  const page = await find(slug);
  if (!page) return null;
  const [inside, sports, logoUrl, trial] = await Promise.all([isInside(userId), clubPlanDisciplines(page.organization_id), logo(page.organization_id), trialLink(page.organization_id)]);
  return {
    slug: page.slug,
    name: page.name,
    logoUrl,
    city: page.city,
    region: page.region,
    country: COUNTRY_OPTIONS.find(({ code }) => code === page.country)?.name ?? null,
    sports: sports.map((one) => DISCIPLINES[one]),
    about: page.about,
    website: page.website,
    instagram: page.instagram,
    phone: page.shows_phone ? page.phone : null,
    email: page.shows_email ? page.email : null,
    trial,
    mayWrite: reaches(page.written_by, inside),
    writeInside: page.written_by === "clubs" && !inside,
    // Nobody has looked at who is behind the others.
    indexed: page.found_by === "everybody" && page.checked,
  };
}

/** What the page says and is not written in it. */
export async function clubPageBasics(organizationId: string): Promise<{ country: string | null; logoUrl: string | null; trial: string | null }> {
  const [[club], logoUrl, trial] = await Promise.all([
    rows<{ country: string | null }>(db, sql`select upper(country_code) as country from zaltyko.organizations where id=${organizationId}::uuid`),
    logo(organizationId),
    trialLink(organizationId),
  ]);
  return { country: COUNTRY_OPTIONS.find(({ code }) => code === club?.country)?.name ?? null, logoUrl, trial };
}

/** The link that the club gives to families, read each time: it may turn it off or make another. */
async function trialLink(organizationId: string): Promise<string | null> {
  try {
    if (!(await isAdmissionStorageAvailable(db))) return null;
    const [link] = await rows<{ token: string }>(
      db,
      sql`select token from zaltyko.admission_links where organization_id=${organizationId}::uuid and enabled and revoked_at is null order by location_id nulls first, created_at desc limit 1`
    );
    return link ? new URL(trialRequestShareUrl("https://zaltyko.com", link.token)).pathname : null;
  } catch (error) {
    logger.error("club_pages.trial_link_failed", error instanceof Error ? new Error(error.name) : undefined);
    return null;
  }
}

async function logo(organizationId: string): Promise<string | null> {
  try {
    const { createOrganizationLogoUrlForOrganization } = await import("@/modules/organizations/infrastructure/organization-logo-storage");
    return await createOrganizationLogoUrlForOrganization(organizationId);
  } catch (error) {
    logger.error("club_pages.logo_failed", error instanceof Error ? error : undefined);
    return null;
  }
}

const A_DAY = 24 * 60 * 60;
const DAILY_MOST = 20;

/** By email to the direction, which answers from its own. Zaltyko keeps no copy of the text: only that something was sent. */
export async function writeToClub(slug: string, userId: string | null, message: { name: string; email: string; text: string }): Promise<void> {
  const page = await find(slug);
  if (!page || !reaches(page.written_by, await isInside(userId))) throw notFound();
  const allowed = await rateLimit({ identifier: `club-message:${page.organization_id}`, limit: DAILY_MOST, window: A_DAY });
  if (!allowed.success) throw new OperationalError("CAPACITY_FULL", "Este club ha recibido hoy muchos mensajes. Prueba mañana.", 429);
  const to = await rows<{ email: string }>(
    db,
    sql`select distinct lower(u.email) as email from zaltyko.organization_members m join auth.users u on u.id=m.user_id
      where m.organization_id=${page.organization_id}::uuid and m.status='active' and m.role='owner' and u.email is not null limit 5`
  );
  // The log of emails keeps the subject: who writes is only inside.
  const subject = "Te escriben desde la ficha de tu club";
  const how = `Contesta a este correo y le llegará a ${message.email}. Hasta entonces no ve tu dirección.`;
  const html = emailFrame({
    subject,
    title: `Te escribe ${message.name}`,
    under: page.name,
    cloth: "turquesa",
    body: `${message.text.split(/\n{2,}/).map(paragraph).join("")}${note(how)}`,
    footer: escapeHtml("Te llega porque en tu ficha has elegido que te puedan escribir. Lo cambias en Club, en «La ficha del club». Zaltyko no guarda el mensaje ni ha comprobado quién lo envía."),
  });
  const key = randomUUID();
  const deliveries = await Promise.all(
    to.map(async ({ email }) => {
      try {
        const accepted = await sendEmailWithLogging({
          to: email, subject, html, text: `${message.text}\n\n${how}`, replyTo: message.email, template: "club-message", tenantId: page.organization_id,
          dedupeKey: `club-message:${key}:${email}`, metadata: { kind: "club_message" },
        });
        return accepted;
      } catch {
        return false;
      }
    })
  );
  if (!deliveries.some(Boolean)) throw new OperationalError("FEATURE_NOT_AVAILABLE", "Ahora mismo no se ha podido enviar. Vuelve a intentarlo dentro de un rato.", 503);
}

export interface PageForReview {
  id: string;
  slug: string;
  name: string;
  city: string;
  about: string | null;
  foundBy: Whom;
  hidden: boolean;
  checked: boolean;
}
/** For whoever runs Zaltyko: the pages of the clubs, the last changed first. */
export async function listPagesForReview(): Promise<PageForReview[]> {
  if (!(await areClubPagesAvailable())) return [];
  return rows<PageForReview>(
    db,
    sql`select p.organization_id::text as id, p.slug, o.name, p.city, p.about, p.found_by as "foundBy", p.hidden_at is not null as hidden,
        exists (select 1 from zaltyko.club_checks k where k.organization_id=o.id and k.checked_name=o.name) as checked
      from zaltyko.club_pages p join zaltyko.organizations o on o.id=p.organization_id order by p.updated_at desc limit 200`
  );
}
export async function hideClubPage(organizationId: string, hide: boolean): Promise<void> {
  if (!(await areClubPagesAvailable())) throw notFound();
  const done = await rows(db, sql`update zaltyko.club_pages set hidden_at=${hide ? sql`clock_timestamp()` : sql`null`} where organization_id=${organizationId}::uuid returning 1`);
  if (!done.length) throw notFound();
}
