import { randomBytes } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { getAppUrl } from "@/lib/env";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { logger } from "@/lib/logger";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, lockCommand } from "@/modules/shared/infrastructure/transactional-records";
import {
  mailboxProofRequired,
  needsMailboxProof,
  readInvitedAccount,
  type InvitedAccount,
} from "@/modules/staff/application/invited-account";
import { sha256Hex } from "@/modules/family-access/domain/family-access-hash";
import {
  FAMILY_BULK_INVITATION_LIMIT,
  invitedWithEverybody,
  FAMILY_INVITATION_RESEND_COOLDOWN_MINUTES,
  FAMILY_INVITATION_TTL_DAYS,
  familyAccessCommandSchema,
  familyIdempotencyKeySchema,
  familyInvitationEmail,
  familyInvitationUrl,
  familyTokenSchema,
  guardianPortalActions,
  guardianPortalStatus,
  type FamilyAccessCommand,
  type GuardianPortalStatus,
} from "@/modules/family-access/domain/family-access-contract";
import {
  assertFamilyManager,
  assertOrganizationOperational,
  auditKey,
  familyAccessTransaction,
  fingerprint,
  iso,
  priorCommand,
  rows,
  type Tx,
} from "@/modules/family-access/application/family-access-shared";

/** Hasta mil tutores por academia en el listado; más se registra, nunca se trunca en silencio. */
const MAX_GUARDIANS = 1000;

/**
 * Una sola respuesta para todo enlace inservible: desconocido, usado,
 * revocado, caducado, de otra cuenta o con el correo cambiado. Nadie puede
 * saber cuál de esos casos se dio.
 */
const invalidInvitation = () =>
  new OperationalError(
    "NOT_FOUND",
    "Este enlace de invitación no es válido para tu cuenta. Puede haber caducado, haberse usado o haberse sustituido: pide uno nuevo a tu academia.",
    404
  );
const conflict = (message: string) => new OperationalError("INVALID_STATE_TRANSITION", message, 409);

export type OwnerGuardianAccessRow = {
  guardianId: string;
  name: string;
  email: string | null;
  athletes: string[];
  status: GuardianPortalStatus;
  actions: ReturnType<typeof guardianPortalActions>;
  invitation: { id: string; revision: number; expiresAt: string; lastSentAt: string | null; grantViewAthletes: boolean } | null;
  linkedSince: string | null;
  canViewAthletes: boolean;
  /**
   * Solo si falta el correo principal: sede desde la que la dirección puede
   * añadirlo con /api/v1/owner/guardians/[guardianId]/contacts (la misma
   * comprobación por sede). Null si tiene correo o si ninguna gimnasta de su
   * familia está hoy inscrita o en un grupo activo de alguna sede.
   */
  contactLocationId: string | null;
  /** She pays the fees of a family: she sees them whatever else she may see. */
  pays: boolean;
  /** The same, as the record of her gymnast shows it. */
  access: GuardianAccess;
};

export type OwnerFamilyAccessList = {
  guardians: OwnerGuardianAccessRow[];
  truncated: boolean;
  /** Where the club is: telephones are written there without a prefix. */
  country: string | null;
};

export type FamilyAccessCommandResult = {
  action: FamilyAccessCommand["action"];
  replayed: boolean;
  /** Enlace para copiarlo una sola vez (invitar o reenviar a un tutor). Nunca en una repetición. */
  link: string | null;
  emailSent: boolean | null;
  invitationId: string | null;
  counts?: { invited: number; emailed: number; skippedNoEmail: number; skippedExisting: number; remaining: number };
};

type GuardianRow = {
  guardian_id: string;
  given_name: string;
  family_name: string;
  auth_user_id: string | null;
  email: string | null;
  athletes: string[] | null;
  /** Those she may see today. */
  seen: string[] | null;
  can_view: boolean;
  pays: boolean;
};

type InvitationRow = {
  id: string;
  guardian_id: string;
  normalized_email: string;
  status: "pending" | "accepted" | "revoked";
  grant_view_athletes: boolean;
  expires_at: string | Date;
  updated_at: string | Date;
  revision: number;
  last_sent_at: string | Date | null;
  accepted_at: string | Date | null;
  accepted_by_user_id: string | null;
  organization_id: string;
  expired: boolean;
};

/** The access of one adult, as her daughter's record shows it. */
export type GuardianAccess = {
  status: GuardianPortalStatus;
  /** Whom she sees in the portal; without access, whom she would: every gymnast of her families. */
  athletes: string[];
  /** False when the club chose that she signs in without seeing them. */
  sees: boolean;
  /** `otherEmail`: her e-mail has changed since, so that link no longer lets her in. */
  invitation: { id: string; revision: number; sentAt: string | null; otherEmail: boolean } | null;
};

/** The access of these adults, for who runs it: the same check as the list. Whoever has no active family is not in the answer. */
export async function readGuardiansAccess(input: {
  organizationId: string;
  locationId: string;
  actor: OperationalActor;
  guardianIds: readonly string[];
}): Promise<Record<string, GuardianAccess>> {
  if (!input.guardianIds.length) return {};
  return familyAccessTransaction(async (tx) => {
    await assertFamilyManager(tx, { ...input, allSites: true });
    const found: GuardianRow[] = [];
    for (const id of input.guardianIds) found.push(...(await rows<GuardianRow>(tx, guardiansQuery(input.organizationId, id))));
    const latest = await latestInvitations(tx, input.organizationId, found.map((row) => row.guardian_id));
    const now = new Date();
    return Object.fromEntries(
      found.map((row): [string, GuardianAccess] => [row.guardian_id, accessRow(row, latest.get(row.guardian_id), now).access])
    );
  });
}

/** `g` belongs today to an active family with an active gymnast; `o` is her club. */
const inAFamily = sql`exists (
        select 1 from zaltyko.family_guardians fg
        join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
        join zaltyko.family_members fm on fm.organization_id=f.organization_id and fm.family_id=f.id
          and fm.starts_on <= (now() at time zone o.default_timezone)::date
          and (fm.ends_on is null or fm.ends_on >= (now() at time zone o.default_timezone)::date)
        join zaltyko.athletes a on a.organization_id=fm.organization_id and a.id=fm.athlete_id and a.is_active
        where fg.organization_id=g.organization_id and fg.guardian_id=g.id and fg.is_active
      )`;

/**
 * Tutores de la academia con al menos un vínculo activo a una familia activa
 * que hoy tiene una gimnasta activa. Correo: el principal de guardian_contacts.
 */
function guardiansQuery(organizationId: string, guardianId?: string) {
  const girls = (only: SQL) => sql`array(
        select distinct coalesce(nullif(btrim(ap.preferred_name),''), ap.given_name) || ' ' || ap.family_name
        from zaltyko.family_guardians fg
        join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
        join zaltyko.family_members fm on fm.organization_id=f.organization_id and fm.family_id=f.id
          and fm.starts_on <= (now() at time zone o.default_timezone)::date
          and (fm.ends_on is null or fm.ends_on >= (now() at time zone o.default_timezone)::date)
        join zaltyko.athletes a on a.organization_id=fm.organization_id and a.id=fm.athlete_id and a.is_active
        join zaltyko.people ap on ap.organization_id=a.organization_id and ap.id=a.person_id
        where fg.organization_id=g.organization_id and fg.guardian_id=g.id and fg.is_active ${only}
        order by 1
      )`;
  return sql`
    select g.id::text as guardian_id, p.given_name, p.family_name, g.auth_user_id::text,
      (select c.normalized_value from zaltyko.guardian_contacts c
        where c.organization_id=g.organization_id and c.guardian_id=g.id and c.kind='email' and c.is_primary
        limit 1) as email,
      ${girls(sql``)} as athletes,
      ${girls(sql`and fg.can_view_athletes`)} as seen,
      exists (select 1 from zaltyko.family_guardians fg2
        where fg2.organization_id=g.organization_id and fg2.guardian_id=g.id and fg2.is_active and fg2.can_view_athletes) as can_view,
      exists (select 1 from zaltyko.family_payers payer
        where payer.organization_id=g.organization_id and payer.guardian_id=g.id and payer.is_primary
          and payer.starts_on <= (now() at time zone o.default_timezone)::date
          and (payer.ends_on is null or payer.ends_on >= (now() at time zone o.default_timezone)::date)) as pays
    from zaltyko.guardians g
    join zaltyko.organizations o on o.id=g.organization_id
    join zaltyko.people p on p.organization_id=g.organization_id and p.id=g.person_id
    where g.organization_id=${organizationId}::uuid and g.is_active
      ${guardianId ? sql`and g.id=${guardianId}::uuid` : sql``}
      and ${inAFamily}
    order by p.family_name, p.given_name, g.id
  `;
}

async function latestInvitations(tx: Tx, organizationId: string, guardianIds: string[]): Promise<Map<string, InvitationRow>> {
  if (guardianIds.length === 0) return new Map();
  const list = await rows<InvitationRow>(tx, sql`
    select distinct on (i.guardian_id) i.id::text, i.guardian_id::text, i.normalized_email, i.status, i.grant_view_athletes,
      i.expires_at, i.revision, i.last_sent_at, i.accepted_at, i.accepted_by_user_id::text, i.organization_id::text,
      (i.expires_at <= clock_timestamp()) as expired
    from zaltyko.guardian_access_invitations i
    where i.organization_id=${organizationId}::uuid
      and i.guardian_id in (${sql.join(guardianIds.map((id) => sql`${id}::uuid`), sql`,`)})
    order by i.guardian_id, i.created_at desc, i.id desc`);
  return new Map(list.map((row): [string, InvitationRow] => [row.guardian_id, row]));
}

/**
 * Para cada tutor sin correo, una sede activa en la que alguna gimnasta de su
 * familia está hoy inscrita (pendiente o activa) o en un grupo activo. Es la
 * misma condición que exige la API de contactos del tutor
 * (activeAnchorGuardianQuery en owner-guardian-contacts), así que editar el
 * correo desde /owner/familias pasa por la misma autorización por sede.
 * Se prefiere la sede elegida en la página.
 */
async function contactLocations(tx: Tx, organizationId: string, preferredLocationId: string, guardianIds: string[]): Promise<Map<string, string>> {
  if (guardianIds.length === 0) return new Map();
  const list = await rows<{ guardian_id: string; location_id: string }>(tx, sql`
    select distinct on (fg.guardian_id) fg.guardian_id::text as guardian_id, anchor.id::text as location_id
    from zaltyko.family_guardians fg
    join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
    join zaltyko.family_members fm on fm.organization_id=fg.organization_id and fm.family_id=f.id
    join zaltyko.athletes a on a.organization_id=fm.organization_id and a.id=fm.athlete_id and a.is_active
    join zaltyko.locations anchor on anchor.organization_id=fg.organization_id and anchor.is_active
    where fg.organization_id=${organizationId}::uuid and fg.is_active
      and fg.guardian_id in (${sql.join(guardianIds.map((id) => sql`${id}::uuid`), sql`,`)})
      and fm.starts_on <= (now() at time zone anchor.timezone)::date
      and (fm.ends_on is null or fm.ends_on >= (now() at time zone anchor.timezone)::date)
      and (
        exists (
          select 1 from zaltyko.enrollments e
          where e.organization_id=fg.organization_id and e.athlete_id=a.id and e.location_id=anchor.id
            and e.status in ('pending', 'active')
            and e.starts_on <= (now() at time zone anchor.timezone)::date
            and (e.ends_on is null or e.ends_on >= (now() at time zone anchor.timezone)::date)
        )
        or exists (
          select 1 from zaltyko.group_memberships gm
          join zaltyko.groups g on g.organization_id=gm.organization_id and g.id=gm.group_id
            and g.location_id=anchor.id and g.status='active'
          where gm.organization_id=fg.organization_id and gm.athlete_id=a.id and gm.status='active'
            and gm.starts_on <= (now() at time zone anchor.timezone)::date
            and (gm.ends_on is null or gm.ends_on >= (now() at time zone anchor.timezone)::date)
        )
      )
    order by fg.guardian_id, (anchor.id = ${preferredLocationId}::uuid) desc, anchor.id`);
  return new Map(list.map((row): [string, string] => [row.guardian_id, row.location_id]));
}

function accessRow(guardian: GuardianRow, invitation: InvitationRow | undefined, now: Date, contactLocationId: string | null = null): OwnerGuardianAccessRow {
  const status = guardianPortalStatus({
    hasLinkedAccount: guardian.auth_user_id !== null,
    latestInvitation: invitation ? { status: invitation.status, expiresAt: iso(invitation.expires_at) } : null,
    now,
  });
  const kept = invitation && ["pending", "expired"].includes(status) ? invitation : null;
  return {
    guardianId: guardian.guardian_id,
    name: `${guardian.given_name} ${guardian.family_name}`.trim(),
    email: guardian.email,
    athletes: guardian.athletes ?? [],
    status,
    actions: guardianPortalActions(status, guardian.email !== null),
    invitation: invitation
      ? {
          id: invitation.id,
          revision: invitation.revision,
          expiresAt: iso(invitation.expires_at),
          lastSentAt: invitation.last_sent_at ? iso(invitation.last_sent_at) : null,
          grantViewAthletes: invitation.grant_view_athletes,
        }
      : null,
    linkedSince: guardian.auth_user_id !== null && invitation?.status === "accepted" && invitation.accepted_at ? iso(invitation.accepted_at) : null,
    canViewAthletes: guardian.can_view,
    contactLocationId: guardian.email === null ? contactLocationId : null,
    pays: guardian.pays,
    access: {
      status,
      athletes: (status === "linked" && guardian.can_view ? guardian.seen : guardian.athletes) ?? [],
      // What was limited stays limited when access is given back.
      sees: status === "linked" || status === "removed" ? guardian.can_view : (invitation?.grant_view_athletes ?? true),
      invitation: kept
        ? { id: kept.id, revision: kept.revision, sentAt: kept.last_sent_at ? iso(kept.last_sent_at) : null, otherEmail: kept.normalized_email !== guardian.email }
        : null,
    },
  };
}

export async function listOwnerFamilyAccess(input: {
  organizationId: string;
  locationId: string;
  actor: OperationalActor;
  /** Con la bandera apagada, solo para retirar el acceso a cuentas vinculadas. */
  removeOnly?: boolean;
}): Promise<OwnerFamilyAccessList> {
  return familyAccessTransaction(async (tx) => {
    await assertFamilyManager(tx, { ...input, allSites: true });
    const guardians = await rows<GuardianRow>(tx, sql`${guardiansQuery(input.organizationId)} limit ${MAX_GUARDIANS + 1}`);
    const truncated = guardians.length > MAX_GUARDIANS;
    if (truncated) logger.error("family_access.guardians_truncated", undefined, { limit: MAX_GUARDIANS });
    const kept = guardians.slice(0, MAX_GUARDIANS);
    const latest = await latestInvitations(tx, input.organizationId, kept.map((row) => row.guardian_id));
    const now = new Date();
    const [club] = await rows<{ country: string }>(tx, sql`select country_code as country from zaltyko.organizations where id=${input.organizationId}::uuid`);
    const country = club?.country ?? null;
    if (input.removeOnly) {
      return {
        guardians: kept
          .map((row) => accessRow(row, latest.get(row.guardian_id), now))
          .filter((row) => row.status === "linked")
          .map((row) => ({ ...row, actions: { invite: false, resend: false, revoke: false, removeAccess: true } })),
        truncated,
        country,
      };
    }
    const anchors = await contactLocations(tx, input.organizationId, input.locationId,
      kept.filter((row) => row.email === null).map((row) => row.guardian_id));
    return {
      guardians: kept.map((row) => accessRow(row, latest.get(row.guardian_id), now, anchors.get(row.guardian_id) ?? null)),
      truncated,
      country,
    };
  }, { allowWhenFlagOff: input.removeOnly === true });
}

/** How many adults of the families sign in, in whole numbers and nobody's name. */
export type FamilyAccessSummary = {
  total: number;
  inside: number;
  /** With a link that still works. */
  waiting: number;
  /** Never invited, or with a link that expired: «invite_all» reaches them. */
  toInvite: number;
  noEmail: number;
};

export async function readFamilyAccessSummary(input: { organizationId: string; locationId: string; actor: OperationalActor }): Promise<FamilyAccessSummary> {
  return familyAccessTransaction(async (tx) => {
    await assertFamilyManager(tx, { ...input, allSites: true });
    // Only what it counts: this is read each time that Club opens.
    const adults = await rows<{ linked: boolean; mail: boolean; status: InvitationRow["status"] | null; expires_at: string | Date | null }>(tx, sql`
      select g.auth_user_id is not null as linked, last.status, last.expires_at,
        exists (select 1 from zaltyko.guardian_contacts c where c.organization_id=g.organization_id and c.guardian_id=g.id and c.kind='email' and c.is_primary) as mail
      from zaltyko.guardians g
      join zaltyko.organizations o on o.id=g.organization_id
      left join lateral (select i.status, i.expires_at from zaltyko.guardian_access_invitations i
        where i.organization_id=g.organization_id and i.guardian_id=g.id order by i.created_at desc, i.id desc limit 1) as last on true
      where g.organization_id=${input.organizationId}::uuid and g.is_active and ${inAFamily}`);
    const now = new Date();
    const all = adults.map(({ linked, mail, status, expires_at }) => ({
      mail,
      status: guardianPortalStatus({ hasLinkedAccount: linked, latestInvitation: status && expires_at ? { status, expiresAt: iso(expires_at) } : null, now }),
    }));
    const count = (test: (one: (typeof all)[number]) => boolean) => all.filter(test).length;
    return {
      total: all.length,
      inside: count(({ status }) => status === "linked"),
      waiting: count(({ status }) => status === "pending"),
      toInvite: count(({ status, mail }) => mail && invitedWithEverybody(status)),
      noEmail: count(({ status, mail }) => !mail && status !== "linked" && status !== "pending"),
    };
  });
}

type PendingEmail = { email: string; token: string; expiresAt: Date; invitationId: string };

async function readGuardian(tx: Tx, organizationId: string, guardianId: string, lock: boolean): Promise<GuardianRow> {
  if (lock) {
    await tx.execute(sql`select id from zaltyko.guardians where organization_id=${organizationId}::uuid and id=${guardianId}::uuid for update`);
  }
  const found = await rows<GuardianRow>(tx, guardiansQuery(organizationId, guardianId));
  const guardian = found[0];
  if (!guardian) throw new OperationalError("NOT_FOUND", "El tutor no está activo o no tiene una familia activa en esta academia.", 404);
  return guardian;
}

async function readInvitation(tx: Tx, organizationId: string, invitationId: string, lock: boolean): Promise<InvitationRow> {
  const found = await rows<InvitationRow>(tx, sql`select id::text, guardian_id::text, normalized_email, status, grant_view_athletes,
      expires_at, updated_at, revision, last_sent_at, accepted_at, accepted_by_user_id::text, organization_id::text,
      (expires_at <= clock_timestamp()) as expired
    from zaltyko.guardian_access_invitations
    where organization_id=${organizationId}::uuid and id=${invitationId}::uuid ${lock ? sql`for update` : sql``}`);
  const row = found[0];
  if (!row) throw new OperationalError("NOT_FOUND", "Invitación no encontrada", 404);
  return row;
}

/**
 * Vínculos familia-tutor activos que la academia ve al invitar, con su
 * versión (updated_at). Al aceptar solo se concede ver gimnastas en estos
 * vínculos, y solo si no han cambiado: un cambio de custodia o una orden
 * judicial registrados entre medias nunca se pisan.
 */
function grantLinksSnapshot(organizationId: string, guardianId: string, grant: boolean) {
  if (!grant) return sql`'[]'::jsonb`;
  return sql`(select coalesce(jsonb_agg(jsonb_build_object('id', fg.id, 'updated_at', fg.updated_at) order by fg.id), '[]'::jsonb)
    from zaltyko.family_guardians fg
    join zaltyko.families f on f.organization_id=fg.organization_id and f.id=fg.family_id and f.is_active
    where fg.organization_id=${organizationId}::uuid and fg.guardian_id=${guardianId}::uuid and fg.is_active)`;
}

/**
 * Espera por tutor entre dos envíos aceptados, también tras revocar e invitar
 * de nuevo: nadie puede inundar un buzón desde /owner.
 */
async function assertGuardianCooldown(tx: Tx, organizationId: string, guardianId: string): Promise<void> {
  if (await guardianInCooldown(tx, organizationId, guardianId)) {
    // 409: it says no to this one. A 429 says nothing about an earlier attempt, and the screen would wait for its answer.
    throw new OperationalError("INVALID_STATE_TRANSITION", `Acabamos de enviar una invitación a esta familia. Espera ${FAMILY_INVITATION_RESEND_COOLDOWN_MINUTES} minutos antes de enviar otra.`, 409);
  }
}

async function guardianInCooldown(tx: Tx, organizationId: string, guardianId: string): Promise<boolean> {
  const recent = await rows<{ recent: boolean }>(tx, sql`select exists (
      select 1 from zaltyko.guardian_access_invitations
      where organization_id=${organizationId}::uuid and guardian_id=${guardianId}::uuid
        and last_sent_at > clock_timestamp() - make_interval(mins => ${FAMILY_INVITATION_RESEND_COOLDOWN_MINUTES})
    ) as recent`);
  return recent[0]?.recent === true;
}

async function createInvitation(tx: Tx, input: {
  organizationId: string;
  guardian: GuardianRow;
  actor: OperationalActor;
  grantViewAthletes: boolean;
}): Promise<PendingEmail> {
  if (!input.guardian.email) throw conflict("El tutor no tiene un correo principal. Añádelo en sus contactos antes de invitarle.");
  if (input.guardian.auth_user_id) throw conflict("Este tutor ya tiene acceso al portal.");
  const pending = await rows<{ id: string }>(tx, sql`select id::text from zaltyko.guardian_access_invitations
    where organization_id=${input.organizationId}::uuid and guardian_id=${input.guardian.guardian_id}::uuid and status='pending'`);
  if (pending.length) throw conflict("Ya hay una invitación pendiente para este tutor. Reenvíala o revócala.");
  await assertGuardianCooldown(tx, input.organizationId, input.guardian.guardian_id);
  const token = randomBytes(32).toString("base64url");
  // last_sent_at queda vacío hasta que el proveedor acepte el correo.
  const inserted = await rows<{ id: string; expires_at: string | Date }>(tx, sql`insert into zaltyko.guardian_access_invitations
      (organization_id, guardian_id, normalized_email, grant_view_athletes, grant_links, invited_by_member_id, token_sha256, expires_at)
    values (${input.organizationId}::uuid, ${input.guardian.guardian_id}::uuid, ${input.guardian.email}, ${input.grantViewAthletes},
      ${grantLinksSnapshot(input.organizationId, input.guardian.guardian_id, input.grantViewAthletes)},
      ${input.actor.memberId}::uuid, ${sha256Hex(token)}, clock_timestamp() + make_interval(days => ${FAMILY_INVITATION_TTL_DAYS}))
    returning id::text, expires_at`);
  const row = inserted[0];
  if (!row) throw new OperationalError("FEATURE_NOT_AVAILABLE", "No se pudo crear la invitación.", 503);
  return { email: input.guardian.email, token, expiresAt: new Date(row.expires_at), invitationId: row.id };
}

/**
 * Reenviar rota el token (el enlace anterior deja de valer), renueva la
 * caducidad, toma el correo principal actual del tutor y vuelve a fijar los
 * vínculos que la academia ve ahora.
 */
async function renewInvitation(tx: Tx, input: {
  organizationId: string;
  guardian: GuardianRow;
  invitation: Pick<InvitationRow, "id" | "grant_view_athletes">;
  /** False takes it away from what it had; it never gives more. */
  grantViewAthletes?: boolean;
  actor: OperationalActor;
}): Promise<PendingEmail> {
  const { organizationId, guardian, invitation, grantViewAthletes = true } = input;
  const grant = invitation.grant_view_athletes && grantViewAthletes;
  const token = randomBytes(32).toString("base64url");
  const updated = await rows<{ expires_at: string | Date }>(tx, sql`update zaltyko.guardian_access_invitations
    set token_sha256=${sha256Hex(token)}, normalized_email=${guardian.email}, invited_by_member_id=${input.actor.memberId}::uuid,
      grant_view_athletes=${grant}, grant_links=${grantLinksSnapshot(organizationId, guardian.guardian_id, grant)},
      expires_at=clock_timestamp() + make_interval(days => ${FAMILY_INVITATION_TTL_DAYS}),
      revision=revision+1, updated_at=clock_timestamp()
    where organization_id=${organizationId}::uuid and id=${invitation.id}::uuid and status='pending' returning expires_at`);
  if (!updated[0] || !guardian.email) throw conflict("La invitación ya no está pendiente.");
  return { email: guardian.email, token, expiresAt: new Date(updated[0].expires_at), invitationId: invitation.id };
}

async function audit(tx: Tx, input: {
  organizationId: string;
  actor: OperationalActor;
  action: string;
  targetType: string;
  targetId: string | null;
  key: string;
  requestHash: string;
  result: Record<string, unknown>;
  after?: Record<string, unknown>;
}) {
  await appendAuditEntry(tx, {
    organizationId: input.organizationId,
    locationId: null,
    actorUserId: input.actor.userId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    idempotencyKey: input.key,
    after: input.after ?? null,
    metadata: { requestHash: input.requestHash, result: input.result, memberId: input.actor.memberId },
  });
}

async function deliverInvitation(organizationName: string, mail: PendingEmail): Promise<boolean> {
  const url = familyInvitationUrl(getAppUrl(), mail.token);
  const message = familyInvitationEmail({ academyName: organizationName, url, expiresAt: mail.expiresAt });
  let accepted = false;
  try {
    accepted = await sendEmailWithLogging({
      to: mail.email,
      subject: message.subject,
      html: message.html,
      text: message.text,
      template: "family_portal_invitation",
      // Un envío por token: reenviar rota el token y vuelve a enviar.
      dedupeKey: `family-invitation:${sha256Hex(mail.token)}`,
      metadata: { invitationId: mail.invitationId },
    });
  } catch (error) {
    logger.error("family_access.invitation_email_failed", error instanceof Error ? error : undefined, { invitationId: mail.invitationId });
    return false;
  }
  if (!accepted) return false;
  // Solo un envío aceptado cuenta para la espera entre envíos. Si el token
  // rotó entretanto, no se toca la fila.
  try {
    await db.execute(sql`update zaltyko.guardian_access_invitations set last_sent_at=clock_timestamp()
      where id=${mail.invitationId}::uuid and token_sha256=${sha256Hex(mail.token)}`);
  } catch (error) {
    logger.error("family_access.invitation_sent_mark_failed", error instanceof Error ? error : undefined, { invitationId: mail.invitationId });
  }
  return true;
}

/**
 * Comandos de la academia sobre el acceso de familias. Cada uno: bandera,
 * candidato, cerrojo del comando, autorización repetida dentro, auditoría con
 * la clave de idempotencia y, después de confirmar, el correo.
 */
export async function runFamilyAccessCommand(input: {
  actor: OperationalActor;
  command: unknown;
  idempotencyKey: string;
}): Promise<FamilyAccessCommandResult> {
  const command = familyAccessCommandSchema.parse(input.command);
  const clientKey = familyIdempotencyKeySchema.parse(input.idempotencyKey);
  const key = auditKey("family_access", input.actor.userId, clientKey);
  const requestHash = fingerprint(command);
  const mails: PendingEmail[] = [];
  let organizationName = "";

  // Retirar acceso funciona aunque la bandera esté apagada (si las tablas
  // existen): apagar la función nunca debe dejar una cuenta viendo datos.
  const result = await familyAccessTransaction(async (tx): Promise<FamilyAccessCommandResult> => {
    await lockCommand(tx, command.organizationId, `${input.actor.userId}:family-access:${clientKey}`);
    const reducesAccess = command.action === "revoke" || command.action === "remove_access";
    await assertFamilyManager(tx, { organizationId: command.organizationId, locationId: command.locationId, actor: input.actor, allSites: true, write: !reducesAccess });
    const prior = await priorCommand(tx, { organizationId: command.organizationId, key, requestHash });
    if (prior) {
      const counts = prior.counts as FamilyAccessCommandResult["counts"] | undefined;
      return {
        action: command.action,
        replayed: true,
        link: null,
        emailSent: null,
        invitationId: typeof prior.invitationId === "string" ? prior.invitationId : null,
        ...(counts ? { counts } : {}),
      };
    }
    // Revocar o retirar acceso sigue siendo posible en una academia inactiva:
    // solo quita acceso.
    const organization = reducesAccess ? null : await assertOrganizationOperational(tx, command.organizationId);
    organizationName = organization?.name ?? "";

    if (command.action === "invite") {
      const guardian = await readGuardian(tx, command.organizationId, command.guardianId, true);
      const mail = await createInvitation(tx, { organizationId: command.organizationId, guardian, actor: input.actor, grantViewAthletes: command.grantViewAthletes });
      mails.push(mail);
      const stored = { action: command.action, invitationId: mail.invitationId, emailSent: null };
      await audit(tx, { organizationId: command.organizationId, actor: input.actor, action: "family_access.invitation_invite", targetType: "guardian_access_invitation", targetId: mail.invitationId, key, requestHash, result: stored, after: { guardianId: guardian.guardian_id, grantViewAthletes: command.grantViewAthletes } });
      return { ...stored, replayed: false, link: familyInvitationUrl(getAppUrl(), mail.token) };
    }

    if (command.action === "invite_all") {
      const guardians = await rows<GuardianRow>(tx, sql`${guardiansQuery(command.organizationId)} limit ${MAX_GUARDIANS * 5}`);
      const latest = await latestInvitations(tx, command.organizationId, guardians.map((row) => row.guardian_id));
      let skippedNoEmail = 0;
      let skippedExisting = 0;
      let remaining = 0;
      for (const guardian of guardians) {
        if (!guardian.email) { skippedNoEmail += 1; continue; }
        const last = latest.get(guardian.guardian_id);
        // To everybody at once goes only who was never invited, or let her link expire. Whoever the club took the access from, or
        // whose invitation it cancelled, is a decision about one person: from her daughter's record.
        const lapsed = last?.status === "pending" && last.expired ? last : null;
        if (guardian.auth_user_id || (last && !lapsed)) { skippedExisting += 1; continue; }
        // Lotes pequeños: el resto se invita en la siguiente llamada.
        if (mails.length >= FAMILY_BULK_INVITATION_LIMIT) { remaining += 1; continue; }
        await tx.execute(sql`select id from zaltyko.guardians where organization_id=${command.organizationId}::uuid and id=${guardian.guardian_id}::uuid for update`);
        if (await guardianInCooldown(tx, command.organizationId, guardian.guardian_id)) { skippedExisting += 1; continue; }
        mails.push(
          lapsed
            ? await renewInvitation(tx, { organizationId: command.organizationId, guardian, invitation: lapsed, grantViewAthletes: command.grantViewAthletes, actor: input.actor })
            : await createInvitation(tx, { organizationId: command.organizationId, guardian, actor: input.actor, grantViewAthletes: command.grantViewAthletes })
        );
      }
      const counts = { invited: mails.length, emailed: 0, skippedNoEmail, skippedExisting, remaining };
      const stored = { action: command.action, invitationId: null, emailSent: null, counts };
      await audit(tx, { organizationId: command.organizationId, actor: input.actor, action: "family_access.invitation_invite_all", targetType: "organization", targetId: command.organizationId, key, requestHash, result: stored, after: { grantViewAthletes: command.grantViewAthletes, invited: mails.length } });
      return { ...stored, replayed: false, link: null };
    }

    if (command.action === "resend") {
      const invitation = await readInvitation(tx, command.organizationId, command.invitationId, true);
      if (invitation.revision !== command.revision) throw new OperationalError("VERSION_CONFLICT", "La invitación cambió. Actualiza el listado antes de continuar.", 409);
      if (invitation.status !== "pending") throw conflict("La invitación ya no está pendiente.");
      const guardian = await readGuardian(tx, command.organizationId, invitation.guardian_id, true);
      if (guardian.auth_user_id) throw conflict("Este tutor ya tiene acceso al portal.");
      if (!guardian.email) throw conflict("El tutor ya no tiene un correo principal. Añádelo antes de reenviar.");
      await assertGuardianCooldown(tx, command.organizationId, guardian.guardian_id);
      const mail = await renewInvitation(tx, { organizationId: command.organizationId, guardian, invitation, actor: input.actor });
      mails.push(mail);
      const stored = { action: command.action, invitationId: invitation.id, emailSent: null };
      await audit(tx, { organizationId: command.organizationId, actor: input.actor, action: "family_access.invitation_resend", targetType: "guardian_access_invitation", targetId: invitation.id, key, requestHash, result: stored, after: { revision: invitation.revision + 1 } });
      return { ...stored, replayed: false, link: familyInvitationUrl(getAppUrl(), mail.token) };
    }

    if (command.action === "revoke") {
      const invitation = await readInvitation(tx, command.organizationId, command.invitationId, true);
      if (invitation.revision !== command.revision) throw new OperationalError("VERSION_CONFLICT", "La invitación cambió. Actualiza el listado antes de continuar.", 409);
      if (invitation.status !== "pending") throw conflict("La invitación ya no está pendiente.");
      await tx.execute(sql`update zaltyko.guardian_access_invitations
        set status='revoked', revoked_by_member_id=${input.actor.memberId}::uuid, revoked_at=clock_timestamp(),
          revision=revision+1, updated_at=clock_timestamp()
        where organization_id=${command.organizationId}::uuid and id=${invitation.id}::uuid`);
      const stored = { action: command.action, invitationId: invitation.id, emailSent: null };
      await audit(tx, { organizationId: command.organizationId, actor: input.actor, action: "family_access.invitation_revoke", targetType: "guardian_access_invitation", targetId: invitation.id, key, requestHash, result: stored });
      return { ...stored, replayed: false, link: null };
    }

    // remove_access: la cuenta deja de estar vinculada; el portal deja de
    // mostrar datos en la siguiente petición (sin caché). El permiso de ver
    // gimnastas del vínculo familiar no se toca.
    const locked = await rows<{ auth_user_id: string | null }>(tx, sql`select auth_user_id::text from zaltyko.guardians
      where organization_id=${command.organizationId}::uuid and id=${command.guardianId}::uuid for update`);
    if (!locked[0]) throw new OperationalError("NOT_FOUND", "Tutor no encontrado", 404);
    if (!locked[0].auth_user_id) throw conflict("Este tutor no tiene una cuenta vinculada.");
    await tx.execute(sql`update zaltyko.guardians set auth_user_id=null, updated_at=clock_timestamp()
      where organization_id=${command.organizationId}::uuid and id=${command.guardianId}::uuid`);
    const stored = { action: command.action, invitationId: null, emailSent: null };
    await audit(tx, { organizationId: command.organizationId, actor: input.actor, action: "family_access.access_removed", targetType: "guardian", targetId: command.guardianId, key, requestHash, result: stored });
    return { ...stored, replayed: false, link: null };
  }, { allowWhenFlagOff: command.action === "remove_access" });

  if (result.replayed || mails.length === 0) return result;
  let emailed = 0;
  for (const mail of mails) {
    if (await deliverInvitation(organizationName, mail)) emailed += 1;
  }
  if (result.counts) return { ...result, counts: { ...result.counts, emailed } };
  return { ...result, emailSent: emailed === 1 };
}

// ---------------------------------------------------------------------------
// Lado de la familia: revisar y aceptar
// ---------------------------------------------------------------------------

/** La misma comprobación de la cuenta que en el equipo. */
async function invitedAccount(tx: Tx, userId: string): Promise<InvitedAccount> {
  const account = await readInvitedAccount(tx, userId);
  if (!account) throw invalidInvitation();
  return account;
}

async function invitationByToken(tx: Tx, token: string, lock: boolean): Promise<InvitationRow> {
  const target = await rows<{ id: string; organization_id: string }>(tx, sql`select id::text, organization_id::text
    from zaltyko.guardian_access_invitations where token_sha256=${sha256Hex(token)}`);
  const found = target[0];
  if (!found) throw invalidInvitation();
  const row = await readInvitation(tx, found.organization_id, found.id, lock);
  // El token pudo rotar mientras esperábamos el cerrojo.
  const still = await rows<{ id: string }>(tx, sql`select id::text from zaltyko.guardian_access_invitations
    where organization_id=${row.organization_id}::uuid and id=${row.id}::uuid and token_sha256=${sha256Hex(token)}`);
  if (!still.length) throw invalidInvitation();
  return row;
}

/**
 * El tutor sigue activo, con una familia activa, y su correo principal actual
 * es el de la invitación: si la academia lo corrigió, el enlace viejo no vale.
 */
async function assertGuardianStillMatches(tx: Tx, row: InvitationRow, lock: boolean): Promise<GuardianRow> {
  let guardian: GuardianRow;
  try {
    guardian = await readGuardian(tx, row.organization_id, row.guardian_id, lock);
  } catch {
    throw invalidInvitation();
  }
  if (guardian.email !== row.normalized_email) throw invalidInvitation();
  return guardian;
}

export type FamilyInvitationInspection = {
  academyName: string;
  grantViewAthletes: boolean;
  /** Su cuenta es anterior a este enlace y no es solo de Google: antes elige otra contraseña desde su correo. */
  mailboxProofRequired: boolean;
};

/** Solo lectura: ni consume el token ni escribe nada. */
export async function inspectFamilyInvitation(input: { userId: string; token: string }): Promise<FamilyInvitationInspection> {
  familyTokenSchema.parse(input.token);
  return familyAccessTransaction(async (tx) => {
    const account = await invitedAccount(tx, input.userId);
    const row = await invitationByToken(tx, input.token, false);
    if (row.status !== "pending" || row.expired || row.normalized_email !== account.email) throw invalidInvitation();
    let organization: { name: string };
    try {
      organization = await assertOrganizationOperational(tx, row.organization_id);
    } catch {
      throw invalidInvitation();
    }
    const guardian = await assertGuardianStillMatches(tx, row, false);
    if (guardian.auth_user_id !== null) throw invalidInvitation();
    return {
      academyName: organization.name,
      grantViewAthletes: row.grant_view_athletes,
      mailboxProofRequired: needsMailboxProof(account, row.updated_at),
    };
  });
}

export type FamilyInvitationAcceptance = { academyName: string; replayed: boolean };

export async function acceptFamilyInvitation(input: { userId: string; token: string }): Promise<FamilyInvitationAcceptance> {
  familyTokenSchema.parse(input.token);
  return familyAccessTransaction(async (tx) => {
    // Mismo orden de cerrojos que los comandos de la academia: academia y
    // comando primero, después la fila de la invitación (y el tutor).
    const target = await invitationByToken(tx, input.token, false);
    await lockCommand(tx, target.organization_id, `${input.userId}:family-invitation:${target.id}`);
    const row = await invitationByToken(tx, input.token, true);
    const account = await invitedAccount(tx, input.userId);
    if (row.normalized_email !== account.email) throw invalidInvitation();
    let organization: { name: string };
    try {
      organization = await assertOrganizationOperational(tx, row.organization_id);
    } catch {
      throw invalidInvitation();
    }
    const guardian = await assertGuardianStillMatches(tx, row, true);
    // Repetición de la misma aceptación (doble clic, red): mismo resultado,
    // solo si la cuenta sigue vinculada a ese tutor.
    if (row.status === "accepted") {
      if (row.accepted_by_user_id !== input.userId || guardian.auth_user_id !== input.userId) throw invalidInvitation();
      return { academyName: organization.name, replayed: true };
    }
    if (row.status !== "pending" || row.expired) throw invalidInvitation();
    if (guardian.auth_user_id !== null) throw invalidInvitation();
    // Una cuenta es como mucho un tutor por academia (índice único).
    const other = await rows<{ id: string }>(tx, sql`select id::text from zaltyko.guardians
      where organization_id=${row.organization_id}::uuid and auth_user_id=${input.userId}::uuid`);
    if (other.length) throw conflict("Tu cuenta ya está vinculada a otra persona de esta academia. Consulta a la academia.");
    if (needsMailboxProof(account, row.updated_at)) throw mailboxProofRequired();

    await tx.execute(sql`update zaltyko.guardians set auth_user_id=${input.userId}::uuid, updated_at=clock_timestamp()
      where organization_id=${row.organization_id}::uuid and id=${row.guardian_id}::uuid and auth_user_id is null`);
    // La academia lo confirmó al invitar: el tutor ve horario, asistencia y
    // avisos, solo en los vínculos concretos que vio entonces y solo si no han
    // cambiado desde la invitación (custodia, orden judicial, baja).
    const granted = row.grant_view_athletes ? await rows<{ id: string }>(tx, sql`update zaltyko.family_guardians fg
        set can_view_athletes=true, updated_at=clock_timestamp()
      from zaltyko.guardian_access_invitations i
      cross join lateral jsonb_to_recordset(i.grant_links) as g(id uuid, updated_at timestamptz)
      where i.organization_id=${row.organization_id}::uuid and i.id=${row.id}::uuid
        and fg.organization_id=i.organization_id and fg.guardian_id=i.guardian_id
        and fg.id=g.id and fg.updated_at=g.updated_at and fg.is_active and not fg.can_view_athletes
      returning fg.id::text`) : [];
    // And without it, she does not see them, whatever the link said before.
    if (!row.grant_view_athletes) {
      await tx.execute(sql`update zaltyko.family_guardians set can_view_athletes=false, updated_at=clock_timestamp()
        where organization_id=${row.organization_id}::uuid and guardian_id=${row.guardian_id}::uuid and is_active and can_view_athletes`);
    }
    const consumed = await rows<{ id: string }>(tx, sql`update zaltyko.guardian_access_invitations
      set status='accepted', accepted_by_user_id=${input.userId}::uuid, accepted_at=clock_timestamp(),
        revision=revision+1, updated_at=clock_timestamp()
      where organization_id=${row.organization_id}::uuid and id=${row.id}::uuid and status='pending' and expires_at > clock_timestamp()
      returning id::text`);
    // Un cerrojo pudo esperar más allá de la caducidad: se deshace todo.
    if (consumed.length !== 1) throw invalidInvitation();
    await appendAuditEntry(tx, {
      organizationId: row.organization_id,
      locationId: null,
      actorUserId: input.userId,
      action: "family_access.invitation_accept",
      targetType: "guardian_access_invitation",
      targetId: row.id,
      idempotencyKey: `family_access_accept_${row.id}`,
      after: { guardianId: row.guardian_id, grantViewAthletes: row.grant_view_athletes, grantedLinks: granted.length },
      metadata: {},
    });
    return { academyName: organization.name, replayed: false };
  });
}
