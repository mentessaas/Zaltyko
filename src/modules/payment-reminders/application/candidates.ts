import { sql } from "drizzle-orm";

import type { DatabaseClient } from "@/lib/db-transactions";
import {
  isFamilyAutomaticCollectionFlagEnabled,
  isFamilyAutomaticSepaCollectionFlagEnabled,
  isProductionDatabase,
  resolveConnectEnvironment,
} from "@/modules/family-collection/application/config";
import { extraJoin, isExtraChargesInstalled } from "@/modules/extra-charges/application/extra-charge-storage";
import { isFamilyCollectionStorageAvailable } from "@/modules/family-collection/application/storage";
import { collectionDate, localCalendarDate } from "@/modules/family-collection/domain/collection-plan";
import { RETURNED_FEE_LINE_TYPE } from "@/modules/family-collection/domain/dispute-effect";
import { invoiceHasLatePending } from "@/modules/family-collection/infrastructure/late-success-sql";
import {
  automaticCollectionHolds,
  isAutomaticCollectionInProgress,
  PENDING_WINDOW_MINUTES,
} from "@/modules/payment-reminders/domain/reminder-policy";

/**
 * Cuota abierta con su tutor pagador y su historial de recordatorios.
 *
 * El destinatario sale únicamente de `family_payer_id` de la cuota (o, si falta,
 * de la factura): la persona que figura como pagadora. Nunca se busca otro
 * tutor, otro familiar ni la ficha de la gimnasta.
 */
export interface ReminderCandidate {
  chargeId: string;
  familyId: string;
  locationId: string;
  locationName: string;
  locationTimezone: string;
  invoiceReference: string;
  currency: string;
  dueAt: Date;
  servicePeriodStart: string;
  outstandingCents: number;
  guardianId: string | null;
  payerFirstName: string | null;
  payerEmail: string | null;
  lastSentAt: Date | null;
  sentCount: number;
  /** Intentos que el proveedor no confirmó; entran en la clave del correo para poder reintentar. */
  failedCount: number;
  hasPendingReservation: boolean;
  /** La cuota espera a su cobro automático: sin recordatorios (automaticCollectionHolds). */
  automaticCollectionHold: boolean;
  /**
   * Ola final (B5): la cuota es la nueva de una domiciliación devuelta por el
   * banco (D2, línea `returned_fee`). El recordatorio la nombra «… · devuelta
   * por el banco», como el portal, para que no parezca un doble cobro.
   */
  returnedByBank?: boolean;
  /** Lo que es cuando no es la cuota del mes: «Matrícula 2026-27». */
  extraName?: string | null;
}

export interface CandidateFilter {
  organizationId: string;
  locationIds: string[];
  chargeIds?: string[];
  /** Solo cuotas con vencimiento anterior a este instante. */
  dueBefore?: Date;
  limit: number;
  /** Instante de la decisión del cobro automático; por defecto, ahora. */
  now?: Date;
}

interface CandidateRow {
  chargeId: string;
  familyId: string;
  locationId: string;
  locationName: string;
  locationTimezone: string;
  invoiceReference: string;
  currency: string;
  dueAt: string;
  servicePeriodStart: string;
  outstandingCents: string;
  guardianId: string | null;
  payerFirstName: string | null;
  payerEmail: string | null;
  lastSentAt: string | null;
  sentCount: string | number;
  failedCount: string | number;
  hasPendingReservation: boolean | null;
  /** Ola final (B5): la factura tiene la línea de la cuota nueva de D2. */
  returnedByBank?: boolean | null;
  extraName?: string | null;
  /** Solo si existen las tablas de la Fase 3 (automaticColumns). */
  collectionMode?: string | null;
  lastAttemptStatus?: string | null;
  lastAttemptNextRetryAt?: string | null;
  lastAttemptCompletedAt?: string | null;
  collectionDayOfMonth?: number | string | null;
  /**
   * Tipo (`card`, `sepa_debit`) de la autorización activa del pagador de la
   * factura en la cuenta de test de la academia (la que usa el cobro), o null.
   */
  activeAuthorizationKind?: string | null;
  /**
   * Ola final (M-A1): la factura tiene un cobro tardío en espera (aviso
   * `late_success_pending` sin aviso de cierre). Solo con las tablas de la Fase 3.
   */
  latePendingCollection?: boolean | null;
}

function safeCents(value: unknown): number {
  const cents = Number(value);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : 0;
}

function uuidList(ids: string[]) {
  return sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `
  );
}

const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;

/**
 * Cobro automático (Fase 3) abierto: bandera encendida y cerrojos de R11
 * abiertos (clave de test, base que no es la de producción). Solo lee
 * variables de entorno; las tablas se comprueban aparte.
 */
function isAutomaticCollectionOpen(): boolean {
  if (!isFamilyAutomaticCollectionFlagEnabled()) return false;
  return resolveConnectEnvironment() === "test" && !isProductionDatabase();
}

/**
 * ¿Espera la cuota a su cobro automático? Un cobro en curso de su factura
 * retiene siempre, aunque la bandera esté apagada o los cerrojos cerrados (el
 * dinero puede estar moviéndose), y también un cobro tardío en espera (ola
 * final, M-A1: el dinero ya está en Stripe). Lo demás, solo con el cobro abierto; ante
 * datos que no se pueden leer, se trata como manual. Con la domiciliación sin
 * activar (`sepaEnabled` apagada), una cuota cuyo pagador paga por
 * domiciliación no espera ningún cobro nuevo: recibe recordatorios.
 */
function automaticHoldOf(row: CandidateRow, now: Date, automaticOpen: boolean, sepaEnabled: boolean): boolean {
  if (isAutomaticCollectionInProgress(row.lastAttemptStatus)) return true;
  // Ola final (M-A1): un cobro tardío en espera ya está cobrado en Stripe
  // aunque el libro aún no lo tenga (el último intento puede ser un hermano
  // `failed` sin reintento). Retiene siempre, como un cobro en curso: pedir
  // ese dinero a la familia sería cobrarle dos veces.
  if (row.latePendingCollection === true) return true;
  if (!automaticOpen || row.collectionMode !== "automatic") return false;
  try {
    const fixedDay = row.collectionDayOfMonth ?? null;
    const day = fixedDay === null ? null : Number(fixedDay);
    const localDate = (value: string | null | undefined) =>
      value ? localCalendarDate(new Date(value), row.locationTimezone) : null;
    return automaticCollectionHolds({
      collectionMode: "automatic",
      automaticCollectionOpen: true,
      lastAttempt: row.lastAttemptStatus
        ? {
            status: row.lastAttemptStatus,
            retryDateLocal: localDate(row.lastAttemptNextRetryAt),
            completedDateLocal: localDate(row.lastAttemptCompletedAt),
          }
        : null,
      collectionDateLocal: collectionDate({
        dueDateLocal: localCalendarDate(new Date(row.dueAt), row.locationTimezone),
        collectionDayOfMonth: day,
      }),
      todayLocal: localCalendarDate(now, row.locationTimezone),
      paymentMethodCollectable: sepaEnabled || row.activeAuthorizationKind !== "sepa_debit",
    });
  } catch {
    return false;
  }
}

export async function loadReminderCandidates(
  client: DatabaseClient,
  filter: CandidateFilter
): Promise<ReminderCandidate[]> {
  if (filter.locationIds.length === 0 || filter.chargeIds?.length === 0) return [];
  const chargeFilter = filter.chargeIds ? sql`and c.id in (${uuidList(filter.chargeIds)})` : sql``;
  const dueFilter = filter.dueBefore ? sql`and c.due_at < ${filter.dueBefore.toISOString()}::timestamptz` : sql``;
  const now = filter.now ?? new Date();
  const automaticOpen = isAutomaticCollectionOpen();
  const sepaEnabled = isFamilyAutomaticSepaCollectionFlagEnabled() === true;
  // Con las tablas de la Fase 3 se lee siempre el último intento de la factura
  // (el abierto, si lo hay, es siempre el último) y el día de cobro de la
  // academia, también con la bandera apagada o los cerrojos cerrados: un cobro
  // en curso retiene los recordatorios igual que bloquea el pago manual. Sin
  // las tablas no hay cobros automáticos y la consulta es la de siempre.
  const collectionTables = await isFamilyCollectionStorageAvailable(client);
  // Tipo de la autorización activa del pagador: solo hace falta con el cobro
  // abierto y la domiciliación sin activar (D2). Las tablas de las Fases 1 y 2
  // existen: los intentos de la Fase 3 las referencian.
  const readsAuthorizationKind = collectionTables && automaticOpen && !sepaEnabled;
  const authorizationColumn = readsAuthorizationKind
    ? sql`
        active_authorization.kind as "activeAuthorizationKind",`
    : sql``;
  const authorizationJoin = readsAuthorizationKind
    ? sql`
      left join lateral (
        select au.payment_method_kind as kind
          from zaltyko.family_payment_authorizations au
          join zaltyko.organization_payment_provider_accounts acc
            on acc.organization_id = au.organization_id
           and acc.id = au.payment_provider_account_id
         where au.organization_id = c.organization_id
           and au.family_id = i.family_id
           and au.family_payer_id = i.family_payer_id
           and au.status = 'active'::zaltyko.payment_authorization_status
           and acc.processor = 'stripe'
           and acc.environment = 'test'::zaltyko.stripe_environment
         limit 1
      ) active_authorization on true`
    : sql``;
  const automaticColumns = collectionTables
    ? sql`
        c.collection_mode::text as "collectionMode",
        last_attempt.status as "lastAttemptStatus",
        to_char(last_attempt.next_retry_at at time zone 'UTC', ${sql.raw(ISO)}) as "lastAttemptNextRetryAt",
        to_char(last_attempt.completed_at at time zone 'UTC', ${sql.raw(ISO)}) as "lastAttemptCompletedAt",
        ocs.collection_day_of_month as "collectionDayOfMonth",
        ${invoiceHasLatePending(sql.raw("c.organization_id"), sql.raw("c.invoice_id"))} as "latePendingCollection",
        ${authorizationColumn}`
    : sql``;
  const automaticJoins = collectionTables
    ? sql`
      left join lateral (
        select a.status, a.next_retry_at, a.completed_at
          from zaltyko.family_collection_attempts a
         where a.organization_id = c.organization_id and a.invoice_id = c.invoice_id
         order by a.attempt_number desc
         limit 1
      ) last_attempt on true
      left join zaltyko.organization_collection_settings ocs
        on ocs.organization_id = c.organization_id
      ${authorizationJoin}`
    : sql``;

  const result = await client.execute(sql`
    select * from (
      select
        c.id::text as "chargeId",
        c.family_id::text as "familyId",
        c.location_id::text as "locationId",
        l.name as "locationName",
        l.timezone as "locationTimezone",
        i.reference as "invoiceReference",
        c.currency as "currency",
        to_char(c.due_at at time zone 'UTC', ${sql.raw(ISO)}) as "dueAt",
        c.service_period_start::text as "servicePeriodStart",
        (c.amount_cents - coalesce((
          select sum(pa.amount_cents) from zaltyko.payment_allocations pa
           where pa.organization_id = c.organization_id and pa.charge_id = c.id
        ), 0))::text as "outstandingCents",
        g.id::text as "guardianId",
        coalesce(nullif(btrim(p.preferred_name), ''), nullif(btrim(p.given_name), '')) as "payerFirstName",
        contact.value as "payerEmail",
        to_char(rem.last_sent_at at time zone 'UTC', ${sql.raw(ISO)}) as "lastSentAt",
        coalesce(rem.sent_count, 0) as "sentCount",
        coalesce(rem.failed_count, 0) as "failedCount",
        coalesce(rem.has_pending, false) as "hasPendingReservation",
        exists (
          select 1
            from zaltyko.invoice_lines rl
           where rl.organization_id = c.organization_id
             and rl.invoice_id = c.invoice_id
             and rl.line_type = ${RETURNED_FEE_LINE_TYPE}
        ) as "returnedByBank",
        extra.name as "extraName",
        ${automaticColumns}
        i.reference as sort_reference
      from zaltyko.charges c
      inner join zaltyko.invoices i
        on i.organization_id = c.organization_id and i.id = c.invoice_id
      inner join zaltyko.invoice_lines own_line
        on own_line.organization_id = c.organization_id and own_line.id = c.invoice_line_id
      ${extraJoin(await isExtraChargesInstalled(client), sql`own_line`)}
      inner join zaltyko.locations l
        on l.organization_id = c.organization_id and l.id = c.location_id
      left join zaltyko.family_payers fp
        on fp.organization_id = c.organization_id
       and fp.family_id = c.family_id
       and fp.id = coalesce(c.family_payer_id, i.family_payer_id)
      left join zaltyko.guardians g
        on g.organization_id = fp.organization_id and g.id = fp.guardian_id and g.is_active
      left join zaltyko.people p
        on p.organization_id = g.organization_id and p.id = g.person_id
      left join lateral (
        select gc.normalized_value as value
          from zaltyko.guardian_contacts gc
         where gc.organization_id = g.organization_id
           and gc.guardian_id = g.id
           and gc.kind = 'email'
         order by gc.is_primary desc, (gc.verified_at is not null) desc, gc.created_at asc, gc.id asc
         limit 1
      ) contact on true
      left join lateral (
        -- Una reserva que caducó sin resolverse (el proceso murió después de
        -- enviar o antes de anotar el resultado) cuenta como enviada: ante la
        -- duda, el límite de días protege a la familia de un segundo aviso.
        select max(coalesce(r.sent_at, r.created_at)) filter (
                 where r.status = 'sent'
                    or (r.status = 'pending' and r.created_at <= now() - make_interval(mins => ${PENDING_WINDOW_MINUTES}))
               ) as last_sent_at,
               count(*) filter (
                 where r.status = 'sent'
                    or (r.status = 'pending' and r.created_at <= now() - make_interval(mins => ${PENDING_WINDOW_MINUTES}))
               ) as sent_count,
               count(*) filter (where r.status = 'failed') as failed_count,
               bool_or(
                 r.status = 'pending'
                 and r.created_at > now() - make_interval(mins => ${PENDING_WINDOW_MINUTES})
               ) as has_pending
          from zaltyko.payment_reminders r
         where r.organization_id = c.organization_id and r.charge_id = c.id
      ) rem on true
      ${automaticJoins}
      where c.organization_id = ${filter.organizationId}::uuid
        and c.location_id in (${uuidList(filter.locationIds)})
        and c.status in ('due', 'partially_paid')
        and i.status not in ('draft', 'void')
        ${chargeFilter}
        ${dueFilter}
    ) open_charges
    where "outstandingCents"::bigint > 0
    order by "dueAt" asc, sort_reference asc, "chargeId" asc
    limit ${filter.limit}
  `);

  return (result.rows as unknown as CandidateRow[]).map((row) => ({
    chargeId: row.chargeId,
    familyId: row.familyId,
    locationId: row.locationId,
    locationName: row.locationName,
    locationTimezone: row.locationTimezone,
    invoiceReference: row.invoiceReference,
    currency: row.currency,
    dueAt: new Date(row.dueAt),
    servicePeriodStart: row.servicePeriodStart,
    outstandingCents: safeCents(row.outstandingCents),
    guardianId: row.guardianId,
    payerFirstName: row.payerFirstName,
    payerEmail: row.payerEmail,
    lastSentAt: row.lastSentAt ? new Date(row.lastSentAt) : null,
    sentCount: Number(row.sentCount),
    failedCount: Number(row.failedCount),
    hasPendingReservation: row.hasPendingReservation === true,
    automaticCollectionHold: collectionTables && automaticHoldOf(row, now, automaticOpen, sepaEnabled),
    returnedByBank: row.returnedByBank === true,
    extraName: row.extraName ?? null,
  }));
}

/**
 * Serializa dos envíos simultáneos sobre las mismas cuotas (doble clic, dos
 * pestañas, un manual y el automático): el segundo espera, ve la reserva del
 * primero y se salta la cuota. Siempre en orden de id para evitar abrazos mortales.
 */
export async function lockCharges(
  tx: DatabaseClient,
  organizationId: string,
  chargeIds: string[]
): Promise<void> {
  if (chargeIds.length === 0) return;
  await tx.execute(sql`
    select c.id from zaltyko.charges c
     where c.organization_id = ${organizationId}::uuid and c.id in (${uuidList(chargeIds)})
     order by c.id
       for update
  `);
}

export interface OrganizationProfile {
  name: string;
  countryCode: string;
  status: string;
}

export async function loadOrganizationProfile(
  client: DatabaseClient,
  organizationId: string
): Promise<OrganizationProfile | null> {
  const result = await client.execute(sql`
    select name, country_code as "countryCode", status::text as status
      from zaltyko.organizations
     where id = ${organizationId}::uuid
  `);
  return (result.rows[0] as unknown as OrganizationProfile | undefined) ?? null;
}

export function localeForCountry(countryCode: string): string {
  return countryCode.toUpperCase() === "MX" ? "es-MX" : "es-ES";
}
