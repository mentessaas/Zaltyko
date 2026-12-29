import { createHash, randomUUID } from "node:crypto";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type Stripe from "stripe";

import { db } from "@/db";
import {
  organizationEntitlements,
  organizationSaasCheckoutOperations,
  organizationSaasCustomers,
  organizationSaasSubscriptions,
  organizationSaasTrials,
  organizationSaasWebhookEvents,
} from "@/db/zaltyko-schema";
import type { TransactionClient } from "@/lib/db-transactions";
import { getAppUrl, getDatabaseUrl } from "@/lib/env";
import {
  isSaasCheckoutEnabled,
  isSaasCheckoutEnabledForMarket,
} from "@/lib/launch/commercial-launch-profile";
import type { SpanishTaxTerritory } from "@/modules/organizations/domain/commercial-market-capabilities";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry } from "@/modules/shared/infrastructure/transactional-records";
import type { OwnerSaasBillingSnapshot } from "../domain/owner-saas-contract";
import { IMMEDIATE_START_CONSENT_VERSION } from "../domain/immediate-start-consent";
import {
  parseSaasCustomerBillingDetails,
  SAAS_BILLING_DETAILS_ERROR_CODES,
  SAAS_BILLING_DETAILS_MESSAGES,
  SPANISH_STRIPE_TAX_ID_TYPE,
  type SaasBillingDetailsRejection,
  type SaasCustomerBillingDetails,
  type SaasCustomerBillingDetailsInput,
} from "../domain/customer-billing-details";
import {
  checkoutSessionMatchesSpanishVat,
  quoteSpanishVat,
  resolveSaasCheckoutTaxPlan,
  SPANISH_VAT_GENERAL_RATE_PERCENT,
  type SaasCheckoutTaxPlan,
  type SpanishVatQuote,
} from "../domain/spanish-vat";
import { SAAS_LOCATION_PRICE_EUR_CENTS } from "../domain/saas-pricing";
import {
  grantOrganizationEntitlement,
  lockOrganizationForSaasMutation,
  resolveEffectiveOrganizationEntitlement,
} from "./entitlement-service";
import { FIRST_CLUBS_MONTHS, firstClubsReference, lockFirstClubs, readFirstClubs } from "./first-clubs";
import { resolveOwnerAccountEmail, resolveSaasOwnerScope } from "./owner-access";
import {
  createSaasStripeClient,
  getSaasStripeConfig,
  priceForPlan,
  priceForLocation,
  type SaasBillingInterval,
  type SelfServePlanCode,
} from "./saas-billing-config";
import {
  assertShortPaidCheckoutCreationAllowed,
  assertShortPaidQaEnvironment,
  isShortPaidQaOrganization,
  resolveShortPaidCheckoutEnvelope,
  shortPaidStripeIdempotencyKey,
  type ShortPaidCheckoutEnvelope,
  type ShortPaidCheckoutIdentity,
} from "./short-paid-checkout-envelope";

const LEASE_MS = 90_000;
export type { OwnerSaasBillingSnapshot } from "../domain/owner-saas-contract";

export async function getOwnerSaasBillingSnapshot(input: {
  userId: string;
  organizationId: string;
  at?: Date;
}): Promise<OwnerSaasBillingSnapshot> {
  const now = input.at ?? new Date();
  const scope = await resolveSaasOwnerScope(input);
  const config = getSaasStripeConfig();
  return db.transaction(async (tx) => {
    const effective = await resolveEffectiveOrganizationEntitlement(
      tx,
      scope.organizationId,
      now
    );
    const [latestTrial] = await tx
      .select()
      .from(organizationSaasTrials)
      .where(eq(organizationSaasTrials.organizationId, scope.organizationId))
      .orderBy(desc(organizationSaasTrials.startedAt))
      .limit(1);
    const [entitlementRow] = await tx
      .select({
        source: organizationEntitlements.source,
        subscriptionId: organizationEntitlements.subscriptionId,
      })
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.organizationId, scope.organizationId))
      .limit(1);
    const [subscription] =
      config && entitlementRow?.subscriptionId
        ? await tx
            .select()
            .from(organizationSaasSubscriptions)
            .where(
              and(
                eq(
                  organizationSaasSubscriptions.id,
                  entitlementRow.subscriptionId
                ),
                eq(
                  organizationSaasSubscriptions.organizationId,
                  scope.organizationId
                ),
                eq(
                  organizationSaasSubscriptions.environment,
                  config.environment
                ),
                eq(
                  organizationSaasSubscriptions.providerAccountReference,
                  config.providerAccountReference
                )
              )
            )
            .limit(1)
        : [];
    const [customer] = config
      ? await tx
          .select({
            customerReference: organizationSaasCustomers.customerReference,
          })
          .from(organizationSaasCustomers)
          .where(
            and(
              eq(
                organizationSaasCustomers.organizationId,
                scope.organizationId
              ),
              eq(organizationSaasCustomers.environment, config.environment),
              eq(
                organizationSaasCustomers.providerAccountReference,
                config.providerAccountReference
              ),
              eq(organizationSaasCustomers.status, "ready")
            )
          )
          .limit(1)
      : [];
    const [pendingOperation] = config
      ? await tx
          .select({ status: organizationSaasCheckoutOperations.status })
          .from(organizationSaasCheckoutOperations)
          .where(
            and(
              eq(
                organizationSaasCheckoutOperations.organizationId,
                scope.organizationId
              ),
              eq(
                organizationSaasCheckoutOperations.environment,
                config.environment
              ),
              eq(
                organizationSaasCheckoutOperations.providerAccountReference,
                config.providerAccountReference
              ),
              inArray(organizationSaasCheckoutOperations.status, [
                "requested",
                "creating_customer",
                "creating_session",
                "open",
                "recovery_required",
              ])
            )
          )
          .limit(1)
      : [];

    const trialCooldownEnd = latestTrial?.cooldownEndsAt ?? null;
    const trialActive =
      latestTrial?.status === "active" &&
      latestTrial.endsAt.getTime() > now.getTime();
    const subscriptionNeedsResolution = Boolean(
      subscription &&
      [
        "active",
        "past_due",
        "unpaid",
        "incomplete",
        "paused",
        "trialing",
      ].includes(subscription.providerStatus)
    );
    const canHaveFreeTime =
      effective.planCode === "free" &&
      !trialActive &&
      !subscriptionNeedsResolution;
    const firstClubs = canHaveFreeTime
      ? await readFirstClubs(tx, { ...scope, at: now })
      : null;
    const trialEligible =
      canHaveFreeTime &&
      (firstClubs?.state === "open" ||
        (firstClubs?.state === "none" &&
          (!trialCooldownEnd || trialCooldownEnd.getTime() <= now.getTime())));
    const isPaid =
      effective.source === "stripe_subscription" &&
      effective.planCode !== "free" &&
      Boolean(subscription);
    const hasOpenSubscription = subscriptionNeedsResolution;
    const hasPortalCustomer = Boolean(
      customer &&
      config?.portalEnabled &&
      subscription &&
      customer.customerReference === subscription.customerReference &&
      isPortalManageableSubscriptionStatus(subscription.providerStatus)
    );
    const [quarantinedEvent] = config ? await tx
      .select({ id: organizationSaasWebhookEvents.id })
      .from(organizationSaasWebhookEvents)
      .where(and(
        eq(organizationSaasWebhookEvents.organizationId, scope.organizationId),
        eq(organizationSaasWebhookEvents.environment, config.environment),
        eq(organizationSaasWebhookEvents.providerAccountReference, config.providerAccountReference),
        eq(organizationSaasWebhookEvents.status, "quarantined"),
      )).limit(1) : [];
    const syncStatus =
      (quarantinedEvent ? "quarantined" : pendingOperation?.status) ??
      (subscription ? "synced" : config ? "ready" : "unavailable");

    return {
      organization: {
        id: scope.organizationId,
        name: scope.organizationName,
      },
      entitlement: {
        planCode: effective.planCode,
        source: effective.source,
        revision: effective.revision,
        effectiveFrom: effective.effectiveFrom.toISOString(),
        effectiveUntil: effective.effectiveUntil?.toISOString() ?? null,
      },
      limits: {
        maxAthletes: effective.limits.athleteLimit,
        maxGroups: effective.limits.groupLimit,
        maxClasses: effective.limits.classLimit,
        maxAcademies: effective.limits.academyLimit,
      },
      trial: {
        eligible: trialEligible,
        startsAt: latestTrial?.startedAt.toISOString() ?? null,
        endsAt: latestTrial?.endsAt.toISOString() ?? null,
        nextEligibleAt:
          firstClubs?.state === "over" ? null : (trialCooldownEnd?.toISOString() ?? null),
        months: firstClubs?.state === "open" ? FIRST_CLUBS_MONTHS : null,
      },
      subscription: subscription
        ? {
            status: subscription.providerStatus,
            billingInterval: subscription.billingInterval,
            currentPeriodEndsAt: subscription.currentPeriodEndsAt.toISOString(),
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          }
        : null,
      syncStatus,
      actions: {
        canStartTrial: trialEligible && !quarantinedEvent,
        canCheckoutStarter:
          Boolean(
            config &&
              isSaasCheckoutEnabledForMarket(config.environment, scope.countryCode) &&
              isCheckoutTaxConfigured(config)
          ) &&
          !isPaid &&
          !hasOpenSubscription &&
          !pendingOperation && !quarantinedEvent,
        canCheckoutGrowth:
          Boolean(
            config &&
              isSaasCheckoutEnabledForMarket(config.environment, scope.countryCode) &&
              isCheckoutTaxConfigured(config)
          ) &&
          !isPaid &&
          !hasOpenSubscription &&
          !pendingOperation && !quarantinedEvent,
        canOpenPortal: hasPortalCustomer && !quarantinedEvent,
      },
    };
  });
}

/** Recover an existing open Checkout by reading only; never reserve or recreate it. */
export async function recoverOwnerSaasCheckout(input: {
  userId: string;
  organizationId: string;
}) {
  const scope = await resolveSaasOwnerScope(input);
  // The frozen natural-expiry experiment is outside delivery recovery.
  if (isShortPaidQaOrganization(scope.organizationId)) return null;
  const config = getSaasStripeConfig();
  if (!config) throw providerUnavailable();
  // A recovered payable URL must obey the same commercial gate as a new Checkout.
  if (!isSaasCheckoutEnabled(config.environment)) throw providerConfigUnavailable();
  if (
    !isSaasCheckoutEnabledForMarket(config.environment, scope.countryCode)
  ) {
    throw saasMarketNotEnabled();
  }
  const readTarget = () => db.transaction(async (tx) => {
    const currentScope = await resolveSaasOwnerScope({ ...input, tx });
    if (
      !isSaasCheckoutEnabledForMarket(config.environment, currentScope.countryCode)
    ) {
      throw saasMarketNotEnabled();
    }
    const [quarantined] = await tx.select({ id: organizationSaasWebhookEvents.id })
      .from(organizationSaasWebhookEvents).where(and(
        eq(organizationSaasWebhookEvents.organizationId, scope.organizationId),
        eq(organizationSaasWebhookEvents.environment, config.environment),
        eq(organizationSaasWebhookEvents.providerAccountReference, config.providerAccountReference),
        eq(organizationSaasWebhookEvents.status, "quarantined"),
      )).limit(1);
    if (quarantined) return null;
    const operations = await tx.select().from(organizationSaasCheckoutOperations).where(and(
      eq(organizationSaasCheckoutOperations.organizationId, scope.organizationId),
      eq(organizationSaasCheckoutOperations.environment, config.environment),
      eq(organizationSaasCheckoutOperations.providerAccountReference, config.providerAccountReference),
      eq(organizationSaasCheckoutOperations.status, "open"),
    )).limit(2);
    if (operations.length !== 1) return null;
    const operation = operations[0]!;
    if (!operation.customerId || !operation.checkoutSessionReference ||
      !operation.sessionExpiresAt || operation.sessionExpiresAt.getTime() <= Date.now() ||
      (operation.planCode !== "starter" && operation.planCode !== "growth")) return null;
    const [customer] = await tx.select({ customerReference: organizationSaasCustomers.customerReference })
      .from(organizationSaasCustomers).where(and(
        eq(organizationSaasCustomers.id, operation.customerId),
        eq(organizationSaasCustomers.organizationId, scope.organizationId),
        eq(organizationSaasCustomers.environment, config.environment),
        eq(organizationSaasCustomers.providerAccountReference, config.providerAccountReference),
        eq(organizationSaasCustomers.status, "ready"),
      )).limit(1);
    return customer?.customerReference ? { operation, customerReference: customer.customerReference } : null;
  });
  const target = await readTarget();
  if (!target) return null;
  const { operation, customerReference } = target;
  let session: Stripe.Checkout.Session;
  try {
    session = await createSaasStripeClient(config).checkout.sessions.retrieve(
      operation.checkoutSessionReference!, { expand: ["line_items.data.price"] }
    );
  } catch { throw providerUnavailable(); }
  if (session.status !== "open" || session.expires_at * 1000 <= Date.now()) return null;
  const expiresAt = validateCheckoutSession(session, {
    config, operation, customerReference,
    priceReference: priceForPlan(config, operation.planCode as SelfServePlanCode, operation.billingInterval),
    requireOpen: true,
    vatQuote: config.environment === "live" && config.taxRates?.esVatGeneral
      ? quoteSpanishVat(expectedUnitAmount(operation.planCode as SelfServePlanCode, operation.billingInterval) +
        (operation.extraLocationQuantity ?? 0) * SAAS_LOCATION_PRICE_EUR_CENTS[operation.billingInterval as SaasBillingInterval])
      : null,
  });
  if (expiresAt.getTime() !== operation.sessionExpiresAt!.getTime()) return null;
  // A webhook or permission change during the provider read must fail closed.
  const current = await readTarget();
  if (!current || current.operation.id !== operation.id ||
    current.operation.checkoutSessionReference !== session.id ||
    current.customerReference !== customerReference ||
    current.operation.requestHash !== operation.requestHash ||
    current.operation.sessionExpiresAt?.getTime() !== expiresAt.getTime()) return null;
  // Live solo entrega un enlace de pago que cobra base + IVA del 21 %.
  return { operationId: operation.id, checkoutUrl: validateCheckoutUrl(session.url),
    expiresAt, status: "pending" as const };
}

export async function startOwnerSaasTrial(input: {
  userId: string;
  organizationId: string;
  idempotencyKey: string;
  at?: Date;
}): Promise<{
  trialId: string;
  startsAt: Date;
  endsAt: Date;
  entitlementRevision: number;
  replayed: boolean;
}> {
  const requestHash = hashPayload({
    organizationId: input.organizationId,
    planCode: "starter",
    version: 1,
  });

  return db.transaction(async (tx) => {
    const scope = await resolveSaasOwnerScope({
      userId: input.userId,
      organizationId: input.organizationId,
      tx,
    });
    await lockOrganizationForSaasMutation(tx, scope.organizationId);
    const now = input.at ?? new Date();

    const [prior] = await tx
      .select()
      .from(organizationSaasTrials)
      .where(
        and(
          eq(organizationSaasTrials.organizationId, scope.organizationId),
          eq(organizationSaasTrials.idempotencyKey, input.idempotencyKey)
        )
      )
      .limit(1);
    if (prior) {
      if (prior.requestHash !== requestHash) {
        throw new OperationalError(
          "IDEMPOTENCY_CONFLICT",
          "La clave ya se usó con otra operación",
          409
        );
      }
      const [entitlement] = await tx
        .select({ revision: organizationEntitlements.revision })
        .from(organizationEntitlements)
        .where(
          eq(organizationEntitlements.organizationId, scope.organizationId)
        )
        .limit(1);
      if (!entitlement) throw schemaUnavailable();
      return {
        trialId: prior.id,
        startsAt: prior.startedAt,
        endsAt: prior.endsAt,
        entitlementRevision: entitlement.revision,
        replayed: true,
      };
    }

    // The six months of the first clubs of the list, instead of the thirty days.
    await lockFirstClubs(tx);
    const firstClubs = await readFirstClubs(tx, { ...scope, at: now });
    if (firstClubs.state === "running") {
      return {
        trialId: firstClubs.waitlistId,
        startsAt: firstClubs.startsAt,
        endsAt: firstClubs.endsAt,
        entitlementRevision: firstClubs.revision,
        replayed: true,
      };
    }

    const effective = await resolveEffectiveOrganizationEntitlement(
      tx,
      scope.organizationId,
      now
    );
    const [subscriptionNeedingResolution] = await tx
      .select({ id: organizationSaasSubscriptions.id })
      .from(organizationSaasSubscriptions)
      .where(
        and(
          eq(
            organizationSaasSubscriptions.organizationId,
            scope.organizationId
          ),
          inArray(organizationSaasSubscriptions.providerStatus, [
            "active",
            "past_due",
            "unpaid",
            "incomplete",
            "paused",
            "trialing",
          ])
        )
      )
      .limit(1);
    if (effective.planCode !== "free" || subscriptionNeedingResolution) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "El trial no está disponible mientras haya una suscripción o acceso de pago",
        409,
        { code: "TRIAL_NOT_ELIGIBLE" }
      );
    }

    const [latestTrial] = await tx
      .select()
      .from(organizationSaasTrials)
      .where(eq(organizationSaasTrials.organizationId, scope.organizationId))
      .orderBy(desc(organizationSaasTrials.startedAt))
      .limit(1);
    if (
      latestTrial?.status === "active" &&
      latestTrial.endsAt.getTime() <= now.getTime()
    ) {
      await tx
        .update(organizationSaasTrials)
        .set({
          status: "expired",
          endedAt: latestTrial.endsAt,
          updatedAt: now,
        })
        .where(eq(organizationSaasTrials.id, latestTrial.id));
    }
    if (firstClubs.state === "open") {
      const endsAt = addUtcCalendarMonthsClamped(now, FIRST_CLUBS_MONTHS);
      const sourceReference = firstClubsReference(firstClubs.waitlistId);
      const { revision } = await grantOrganizationEntitlement(tx, {
        organizationId: scope.organizationId,
        planCode: "starter",
        source: "contract",
        sourceReference,
        subscriptionId: null,
        trialId: null,
        effectiveFrom: now,
        effectiveUntil: endsAt,
      });
      await appendAuditEntry(tx, {
        organizationId: scope.organizationId,
        locationId: null,
        actorUserId: input.userId,
        action: "saas.first_clubs_started",
        targetType: "organization",
        targetId: scope.organizationId,
        idempotencyKey: sourceReference,
        after: { planCode: "starter", effectiveUntil: endsAt.toISOString() },
      });
      return {
        trialId: firstClubs.waitlistId,
        startsAt: now,
        endsAt,
        entitlementRevision: revision,
        replayed: false,
      };
    }
    if (firstClubs.state === "over") {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Tu club ya ha tenido sus meses gratis de Club",
        409,
        { code: "TRIAL_NOT_ELIGIBLE" }
      );
    }
    if (latestTrial && latestTrial.cooldownEndsAt.getTime() > now.getTime()) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "La academia aún no puede activar otra prueba",
        409,
        {
          code: "TRIAL_NOT_ELIGIBLE",
          nextEligibleAt: latestTrial.cooldownEndsAt.toISOString(),
        }
      );
    }

    const endsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const cooldownEndsAt = addUtcCalendarMonthsClamped(now, 12);
    const [trial] = await tx
      .insert(organizationSaasTrials)
      .values({
        organizationId: scope.organizationId,
        startedByMemberId: scope.memberId,
        status: "active",
        idempotencyKey: input.idempotencyKey,
        requestHash,
        startedAt: now,
        endsAt,
        cooldownEndsAt,
      })
      .returning();
    if (!trial) throw schemaUnavailable();

    const updatedEntitlement = await grantOrganizationEntitlement(tx, {
      organizationId: scope.organizationId,
      planCode: "starter",
      source: "trial",
      sourceReference: `saas-trial:${trial.id}`,
      subscriptionId: null,
      trialId: trial.id,
      effectiveFrom: trial.startedAt,
      effectiveUntil: trial.endsAt,
    });

    return {
      trialId: trial.id,
      startsAt: trial.startedAt,
      endsAt: trial.endsAt,
      entitlementRevision: updatedEntitlement.revision,
      replayed: false,
    };
  });
}

export async function createOwnerSaasCheckout(input: {
  userId: string;
  organizationId: string;
  planCode: SelfServePlanCode;
  billingInterval: SaasBillingInterval;
  idempotencyKey: string;
  /** Territorio fiscal declarado por la dirección de una academia de España. */
  taxTerritory?: SpanishTaxTerritory | null;
  /** Casilla obligatoria: inicio inmediato y pérdida del desistimiento. */
  immediateStartConsent?: boolean;
  /**
   * Razón social y NIF/NIE/CIF de la factura. Obligatorios con IVA español;
   * se validan (carácter de control incluido) antes de bloquear o escribir y
   * se guardan en el Customer de Stripe, nunca en la base de datos.
   */
  billingDetails?: SaasCustomerBillingDetailsInput | null;
  at?: Date;
}): Promise<{
  operationId: string;
  checkoutUrl: string;
  expiresAt: Date;
  status: "pending";
  replayed: boolean;
}> {
  const config = getSaasStripeConfig();
  if (!config) throw providerConfigUnavailable();
  // Reject before reserving a DB operation, creating a customer or calling Stripe.
  if (!isSaasCheckoutEnabled(config.environment)) throw providerConfigUnavailable();
  const stripe = createSaasStripeClient(config);
  const checkoutIdentity: ShortPaidCheckoutIdentity = {
    organizationId: input.organizationId,
    planCode: input.planCode,
    billingInterval: input.billingInterval,
    priceReference: priceForPlan(config, input.planCode, input.billingInterval),
    config,
    // Do not initialize or inspect database configuration for normal Checkout.
    appUrl: isShortPaidQaOrganization(input.organizationId) ? getAppUrl() : "",
    databaseUrl: isShortPaidQaOrganization(input.organizationId) ? getDatabaseUrl() : "",
  };
  assertShortPaidQaEnvironment(checkoutIdentity);

  // Asignado dentro de la transacción; la aserción evita que TypeScript lo
  // estreche a { kind: "none" } por la inicialización.
  let taxPlan = { kind: "none" } as AcceptedCheckoutTaxPlan;
  let billingDetails = null as SaasCustomerBillingDetails | null;
  const reservation = await db.transaction(async (tx) => {
    let scope = await resolveSaasOwnerScope({
      userId: input.userId,
      organizationId: input.organizationId,
      tx,
    });
    if (
      !isSaasCheckoutEnabledForMarket(config.environment, scope.countryCode)
    ) {
      throw saasMarketNotEnabled();
    }
    // Contrato fiscal antes de bloquear o escribir: Live sin Tax Rate de IVA
    // (503) o un territorio fuera del IVA (403/422) no dejan rastro.
    taxPlan = acceptedCheckoutTaxPlan(config, scope, input.taxTerritory);
    assertImmediateStartConsent(taxPlan, input.immediateStartConsent);
    // Un NIF con el control incorrecto no llega a reservar ni a Stripe.
    billingDetails = acceptedBillingDetails(taxPlan, input.billingDetails);
    await lockOrganizationForSaasMutation(tx, scope.organizationId);
    if (config.environment === "live") {
      scope = await resolveSaasOwnerScope({
        userId: input.userId,
        organizationId: input.organizationId,
        tx,
      });
      if (
        !isSaasCheckoutEnabledForMarket(config.environment, scope.countryCode)
      ) {
        throw saasMarketNotEnabled();
      }
      taxPlan = acceptedCheckoutTaxPlan(config, scope, input.taxTerritory);
    }
    const now = input.at ?? new Date();
    const priceReference = priceForPlan(
      config,
      input.planCode,
      input.billingInterval
    );
    const activeLocationResult = await tx.execute(sql`select count(*)::int as count
      from zaltyko.locations where organization_id=${scope.organizationId}::uuid and is_active`);
    const activeLocations = Number(activeLocationResult.rows[0]?.count ?? 0);
    if (!Number.isSafeInteger(activeLocations) || activeLocations < 1) throw providerUnavailable();
    const extraLocationQuantity = Math.max(activeLocations - 1, 0);
    const checkoutIdentityPayload = {
      organizationId: scope.organizationId,
      planCode: input.planCode,
      billingInterval: input.billingInterval,
      environment: config.environment,
      providerAccountReference: config.providerAccountReference,
      priceReference,
      extraLocationQuantity,
    };
    // v4: los datos de factura los recoge Zaltyko (validados) y Checkout ya no
    // pide NIF ni razón social. v3 y v2 siguen aceptándose para recuperar
    // operaciones anteriores con su cuerpo exacto.
    const requestHash = checkoutRequestHash(checkoutIdentityPayload, 5);
    const { extraLocationQuantity: _extraLocationQuantity, ...previousIdentity } = checkoutIdentityPayload;
    const acceptedHashes = [4, 3, 2].map((version) =>
      checkoutRequestHash(previousIdentity, version as CheckoutRequestVersion));

    const [existing] = await tx
      .select()
      .from(organizationSaasCheckoutOperations)
      .where(
        and(
          eq(
            organizationSaasCheckoutOperations.organizationId,
            scope.organizationId
          ),
          eq(
            organizationSaasCheckoutOperations.environment,
            config.environment
          ),
          eq(
            organizationSaasCheckoutOperations.idempotencyKey,
            input.idempotencyKey
          )
        )
      )
      .limit(1);

    if (existing) {
      const qaEnvelope = resolveShortPaidCheckoutEnvelope({
        identity: checkoutIdentity, operation: existing,
      });
      const matchesRequest = qaEnvelope
        ? existing.requestHash === qaEnvelope.requestHash
        : existing.requestHash === requestHash || acceptedHashes.includes(existing.requestHash);
      if (!matchesRequest) {
        throw new OperationalError(
          "IDEMPOTENCY_CONFLICT",
          "La clave ya se usó con otra operación",
          409
        );
      }
      if (
        existing.status === "open" &&
        existing.checkoutSessionReference &&
        existing.sessionExpiresAt &&
        existing.sessionExpiresAt.getTime() > now.getTime()
      ) {
        return {
          operation: existing,
          replayed: true,
          readExisting: true,
          priceReference,
        };
      }
      if (
        existing.status === "open" &&
        existing.sessionExpiresAt &&
        existing.sessionExpiresAt.getTime() <= now.getTime()
      ) {
        await tx
          .update(organizationSaasCheckoutOperations)
          .set({ status: "expired", updatedAt: sql`now()` })
          .where(eq(organizationSaasCheckoutOperations.id, existing.id));
        return { expiredOperationId: existing.id };
      }
      if (existing.status === "completed") {
        throw subscriptionAlreadyExists();
      }
      if (existing.status === "expired") {
        throw checkoutExpired(existing.id);
      }
      if (existing.status === "failed") {
        throw checkoutFailed(existing.id);
      }
      if (existing.status === "open") {
        throw checkoutRecoveryRequired(existing.id);
      }
      // A known QA session can be inspected after the creation cutoff, but a
      // missing/uncertain session must never be recreated late via Stripe's key.
      if (qaEnvelope && existing.status === "recovery_required" &&
        existing.checkoutSessionReference && existing.sessionExpiresAt) {
        return { operation: existing, replayed: true, readExisting: true, priceReference };
      }
      if (
        ["creating_customer", "creating_session"].includes(existing.status) &&
        existing.leaseUntil &&
        existing.leaseUntil.getTime() > now.getTime()
      ) {
        throw checkoutInProgress(existing.id);
      }

      const recoveryAgeMs = now.getTime() - existing.createdAt.getTime();
      if (
        existing.status === "recovery_required" ||
        existing.status === "creating_customer" ||
        existing.status === "creating_session" ||
        existing.status === "requested"
      ) {
        if (recoveryAgeMs < 0 || recoveryAgeMs >= 23 * 60 * 60 * 1000) {
          throw checkoutRecoveryRequired(existing.id);
        }
      } else {
        throw checkoutRecoveryRequired(existing.id);
      }
      assertShortPaidCheckoutCreationAllowed(qaEnvelope);

      const [claimed] = await tx
        .update(organizationSaasCheckoutOperations)
        .set({
          status: "creating_customer",
          leaseToken: randomUUID(),
          leaseUntil: sql`clock_timestamp() + ${LEASE_MS} * interval '1 millisecond'`,
          fencingVersion: sql`${organizationSaasCheckoutOperations.fencingVersion} + 1`,
          attempts: sql`${organizationSaasCheckoutOperations.attempts} + 1`,
          updatedAt: sql`now()`,
          lastErrorCode: null,
        })
        .where(
          and(
            eq(organizationSaasCheckoutOperations.id, existing.id),
            eq(organizationSaasCheckoutOperations.status, existing.status),
            sql`(${organizationSaasCheckoutOperations.leaseUntil} is null or ${organizationSaasCheckoutOperations.leaseUntil} <= clock_timestamp())`
          )
        )
        .returning();
      if (!claimed) throw providerUnavailable();
      return {
        operation: claimed,
        replayed: true,
        readExisting: false,
        priceReference,
      };
    }

    if (isShortPaidQaOrganization(scope.organizationId)) {
      // One technical experiment per fixture. A new browser idempotency key
      // must not restart the 24h window after expiry/failure/uncertain payment.
      const [priorQaOperation] = await tx.select({ id: organizationSaasCheckoutOperations.id })
        .from(organizationSaasCheckoutOperations)
        .where(eq(organizationSaasCheckoutOperations.organizationId, scope.organizationId))
        .limit(1);
      if (priorQaOperation) throw checkoutRecoveryRequired(priorQaOperation.id);
    }

    const effective = await resolveEffectiveOrganizationEntitlement(
      tx,
      scope.organizationId,
      now
    );
    // Time given for nothing, with an end, never stops a club from buying.
    const givenForFree =
      effective.source === "trial" ||
      (effective.source === "contract" && effective.effectiveUntil !== null);
    if (effective.planCode !== "free" && !givenForFree) {
      throw subscriptionAlreadyExists();
    }

    const [activeSubscription] = await tx
      .select({ id: organizationSaasSubscriptions.id })
      .from(organizationSaasSubscriptions)
      .where(
        and(
          eq(
            organizationSaasSubscriptions.organizationId,
            scope.organizationId
          ),
          inArray(organizationSaasSubscriptions.providerStatus, [
            "active",
            "past_due",
            "unpaid",
            "incomplete",
            "paused",
            "trialing",
          ])
        )
      )
      .limit(1);
    if (activeSubscription) throw subscriptionAlreadyExists();

    const [pending] = await tx
      .select({ id: organizationSaasCheckoutOperations.id })
      .from(organizationSaasCheckoutOperations)
      .where(
        and(
          eq(
            organizationSaasCheckoutOperations.organizationId,
            scope.organizationId
          ),
          inArray(organizationSaasCheckoutOperations.status, [
            "requested",
            "creating_customer",
            "creating_session",
            "open",
            "recovery_required",
          ])
        )
      )
      .limit(1);
    if (pending) throw checkoutInProgress(pending.id);

    const operationId = randomUUID();
    const leaseToken = randomUUID();
    const qaEnvelope = resolveShortPaidCheckoutEnvelope({
      identity: checkoutIdentity,
      // The QA hash binds this server timestamp; both hash and timestamp are
      // persisted atomically, and every retry derives from the persisted row.
      createdAt: new Date(),
    });
    assertShortPaidCheckoutCreationAllowed(qaEnvelope);
    const [operation] = await tx
      .insert(organizationSaasCheckoutOperations)
      .values({
        id: operationId,
        organizationId: scope.organizationId,
        requestedByMemberId: scope.memberId,
        environment: config.environment,
        providerAccountReference: config.providerAccountReference,
        idempotencyKey: input.idempotencyKey,
        requestHash: qaEnvelope?.requestHash ?? requestHash,
        planCode: input.planCode,
        billingInterval: input.billingInterval,
        extraLocationQuantity,
        status: "creating_customer",
        stripeIdempotencyKey: qaEnvelope
          ? shortPaidStripeIdempotencyKey(operationId, qaEnvelope.requestHash)
          : `zaltyko-saas-checkout-${operationId}`,
        ...(qaEnvelope ? { createdAt: qaEnvelope.createdAt } : {}),
        leaseToken,
        leaseUntil: sql`clock_timestamp() + ${LEASE_MS} * interval '1 millisecond'`,
        fencingVersion: 1,
        attempts: 1,
      })
      .returning();
    if (!operation) throw providerUnavailable();
    return {
      operation,
      replayed: false,
      readExisting: false,
      priceReference,
    };
  });

  if ("expiredOperationId" in reservation) {
    if (!reservation.expiredOperationId) throw providerUnavailable();
    throw checkoutExpired(reservation.expiredOperationId);
  }

  const operation = reservation.operation;
  const getQaEnvelope = () => resolveShortPaidCheckoutEnvelope({
    identity: checkoutIdentity, operation,
  });
  const qaEnvelope = getQaEnvelope();
  // El ensayo QA congelado nunca lleva impuesto: conserva su payload exacto.
  const vatTaxRate = !qaEnvelope && taxPlan.kind === "es_vat_general"
    ? taxPlan.taxRateReference : null;
  const vatQuote = vatTaxRate
    ? quoteSpanishVat(expectedUnitAmount(input.planCode, input.billingInterval) +
      (operation.extraLocationQuantity ?? 0) * SAAS_LOCATION_PRICE_EUR_CENTS[input.billingInterval])
    : null;
  // A Stripe idempotency key must always retain its original request body.
  // Only v3/v4 normal operations opt out of dashboard currency localization;
  // persisted v2 recoveries and the frozen short-paid QA envelope stay exact.
    const operationIdentity = {
    organizationId: operation.organizationId,
    planCode: input.planCode,
    billingInterval: input.billingInterval,
    environment: config.environment,
    providerAccountReference: config.providerAccountReference,
    priceReference: reservation.priceReference,
    extraLocationQuantity: operation.extraLocationQuantity ?? 0,
  };
  const newClubCheckout = operation.requestHash === checkoutRequestHash(operationIdentity, 5);
  const { extraLocationQuantity: _legacyExtraLocationQuantity, ...legacyOperationIdentity } = operationIdentity;
  const zaltykoBillingDetails = !qaEnvelope && (newClubCheckout ||
    operation.requestHash === checkoutRequestHash(legacyOperationIdentity, 4));
  const fixedCurrency = !qaEnvelope && (newClubCheckout || zaltykoBillingDetails ||
    operation.requestHash === checkoutRequestHash(legacyOperationIdentity, 3));
  const assertQaCreationAllowed = () => assertShortPaidCheckoutCreationAllowed(getQaEnvelope());
  const customerKey = `zaltyko-saas-customer-${operation.organizationId}-${config.environment}-${createHash("sha256").update(config.providerAccountReference).digest("hex").slice(0, 8)}`;
  const customerHash = hashPayload({
    organizationId: operation.organizationId,
    environment: config.environment,
    providerAccountReference: config.providerAccountReference,
  });
  if (reservation.readExisting) {
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(
        operation.checkoutSessionReference!,
        { expand: ["line_items.data.price"] }
      );
    } catch {
      throw providerUnavailable();
    }
    if (!operation.customerId) throw checkoutRecoveryRequired(operation.id);
    const [savedCustomer] = await db
      .select({
        customerReference: organizationSaasCustomers.customerReference,
      })
      .from(organizationSaasCustomers)
      .where(
        and(
          eq(organizationSaasCustomers.id, operation.customerId),
          eq(
            organizationSaasCustomers.organizationId,
            operation.organizationId
          ),
          eq(organizationSaasCustomers.environment, config.environment),
          eq(
            organizationSaasCustomers.providerAccountReference,
            config.providerAccountReference
          ),
          eq(organizationSaasCustomers.status, "ready")
        )
      )
      .limit(1);
    if (!savedCustomer?.customerReference) {
      throw checkoutRecoveryRequired(operation.id);
    }
    const expiresAt = validateCheckoutSession(session, {
      config,
      operation,
      customerReference: savedCustomer.customerReference,
      priceReference: reservation.priceReference,
      requireOpen: false,
      qaEnvelope,
      vatQuote,
    });
    if (
      session.status === "expired" ||
      (session.status === "open" && expiresAt.getTime() <= Date.now())
    ) {
      await db
        .update(organizationSaasCheckoutOperations)
        .set({ status: "expired", updatedAt: sql`now()` })
        .where(
          and(
            eq(organizationSaasCheckoutOperations.id, operation.id),
            eq(organizationSaasCheckoutOperations.status, "open"),
            eq(
              organizationSaasCheckoutOperations.checkoutSessionReference,
              session.id
            )
          )
        );
      throw checkoutExpired(operation.id);
    }
    if (
      session.status !== "open" ||
      !operation.sessionExpiresAt ||
      operation.sessionExpiresAt.getTime() !== expiresAt.getTime()
    ) {
      throw checkoutRecoveryRequired(operation.id);
    }
    return {
      operationId: operation.id,
      checkoutUrl: validateCheckoutUrl(session.url),
      expiresAt,
      status: "pending",
      replayed: reservation.replayed,
    };
  }

  const leaseToken = operation.leaseToken;
  if (!leaseToken) throw providerUnavailable();
  const fencingVersion = Number(operation.fencingVersion);
  let customerReference: string | null = null;
  let customerId: string | null = null;

  try {
    assertQaCreationAllowed();
    await validateConfiguredPrice(
      stripe,
      config,
      input.planCode,
      input.billingInterval,
      reservation.priceReference,
      Boolean(qaEnvelope)
    );
    if (vatTaxRate) await validateConfiguredSpanishVatRate(stripe, config, vatTaxRate);

    const [savedCustomer] = await db
      .select()
      .from(organizationSaasCustomers)
      .where(
        and(
          eq(
            organizationSaasCustomers.organizationId,
            operation.organizationId
          ),
          eq(organizationSaasCustomers.environment, config.environment),
          eq(
            organizationSaasCustomers.providerAccountReference,
            config.providerAccountReference
          )
        )
      )
      .limit(1);

    if (
      savedCustomer &&
      (savedCustomer.creationIdempotencyKey !== customerKey ||
        savedCustomer.creationRequestHash !== customerHash)
    ) {
      throw providerUnavailable();
    }

    if (savedCustomer?.status === "ready" && savedCustomer.customerReference) {
      customerReference = savedCustomer.customerReference;
      customerId = savedCustomer.id;
    } else {
      const [customerReservation] = savedCustomer
        ? [savedCustomer]
        : await db
            .insert(organizationSaasCustomers)
            .values({
              organizationId: operation.organizationId,
              environment: config.environment,
              providerAccountReference: config.providerAccountReference,
              status: "creating",
              creationIdempotencyKey: customerKey,
              creationRequestHash: customerHash,
            })
            .onConflictDoNothing()
            .returning();
      if (!customerReservation) {
        const [concurrentCustomer] = await db
          .select()
          .from(organizationSaasCustomers)
          .where(
            and(
              eq(
                organizationSaasCustomers.organizationId,
                operation.organizationId
              ),
              eq(organizationSaasCustomers.environment, config.environment),
              eq(
                organizationSaasCustomers.providerAccountReference,
                config.providerAccountReference
              )
            )
          )
          .limit(1);
        if (
          concurrentCustomer?.status !== "ready" ||
          !concurrentCustomer.customerReference
        ) {
          throw providerUnavailable();
        }
        customerId = concurrentCustomer.id;
        customerReference = concurrentCustomer.customerReference;
      } else if (
        customerReservation.status === "ready" &&
        customerReservation.customerReference
      ) {
        customerId = customerReservation.id;
        customerReference = customerReservation.customerReference;
      } else {
        assertQaCreationAllowed();
        const customer = await stripe.customers.create(
          {
            metadata: {
              zaltyko_saas: "true",
              organization_id: operation.organizationId,
            },
          },
          { idempotencyKey: customerKey }
        );
        const [readyCustomer] = await db
          .update(organizationSaasCustomers)
          .set({
            status: "ready",
            customerReference: customer.id,
            attempts: sql`${organizationSaasCustomers.attempts} + 1`,
            updatedAt: sql`now()`,
            lastErrorCode: null,
          })
          .where(
            and(
              eq(organizationSaasCustomers.id, customerReservation.id),
              eq(organizationSaasCustomers.environment, config.environment),
              eq(
                organizationSaasCustomers.providerAccountReference,
                config.providerAccountReference
              )
            )
          )
          .returning();
        if (!readyCustomer) throw providerUnavailable();
        customerId = readyCustomer.id;
        customerReference = customer.id;
      }
    }

    if (!customerReference || !customerId) throw providerUnavailable();

    // Razón social y un único NIF español validado en el Customer antes de la
    // sesión: cada factura los copia y Checkout ya no muestra el campo de NIF
    // (tampoco con la carga v2/v3, porque el Customer ya tiene uno guardado).
    // El ensayo QA congelado no se toca.
    // También el email de la cuenta del Owner, para que Checkout muestre el
    // contacto prellenado en lugar de pedirlo vacío.
    if (billingDetails && !qaEnvelope) {
      await applyCustomerBillingDetails(
        stripe,
        customerReference,
        billingDetails,
        await ownerCheckoutEmail(input.userId)
      );
    }

    const leaseResult = await db.transaction(async (tx) => {
      return tx
        .update(organizationSaasCheckoutOperations)
        .set({
          status: "creating_session",
          customerId,
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(organizationSaasCheckoutOperations.id, operation.id),
            eq(organizationSaasCheckoutOperations.status, "creating_customer"),
            eq(organizationSaasCheckoutOperations.leaseToken, leaseToken),
            eq(
              organizationSaasCheckoutOperations.fencingVersion,
              fencingVersion
            ),
            sql`${organizationSaasCheckoutOperations.leaseUntil} > clock_timestamp()`
          )
        )
        .returning({ id: organizationSaasCheckoutOperations.id });
    });
    if (leaseResult.length === 0) throw checkoutInProgress(operation.id);

    await resolveSaasOwnerScope({
      userId: input.userId,
      organizationId: operation.organizationId,
    });
    const metadata = {
      zaltyko_saas: "true",
      organization_saas_checkout_operation_id: operation.id,
      organization_id: operation.organizationId,
      plan_code: input.planCode,
      billing_interval: input.billingInterval,
      provider_account_reference: config.providerAccountReference,
      environment: config.environment,
      // Contratación con IVA español: datos que lee n8n en `invoice.paid` para
      // emitir la factura ZA en FacturaDirecta, y constancia del consentimiento.
      ...(vatTaxRate ? {
        zaltyko_plan: input.planCode,
        zaltyko_academy_id: operation.organizationId,
        immediate_start_consent: IMMEDIATE_START_CONSENT_VERSION,
      } : {}),
    };
    const integrationIdentifier = stableIntegrationIdentifier(operation.id);
    const returnUrl = checkoutReturnUrl(operation.organizationId, "confirming");
    const cancelUrl = checkoutReturnUrl(operation.organizationId, "cancelled");
    // Recheck the real clock/config after auth/DB/provider waits, immediately
    // before the external mutation. Normal Checkout retains its exact payload.
    assertQaCreationAllowed();
    const createdSession = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        ...(fixedCurrency ? { adaptive_pricing: { enabled: false } } : {}),
        customer: customerReference,
        // The price is the one on the pages, for everybody.
        allow_promotion_codes: false,
        line_items: [
          {
            price: reservation.priceReference,
            quantity: 1,
            ...(vatTaxRate ? { tax_rates: [vatTaxRate] } : {}),
          },
          ...((operation.extraLocationQuantity ?? 0) > 0 ? [{
            price: priceForLocation(config, input.billingInterval),
            quantity: operation.extraLocationQuantity,
            ...(vatTaxRate ? { tax_rates: [vatTaxRate] } : {}),
          }] : []),
        ],
        // Siempre factura completa (art. 6 RD 1619/2012), emitida fuera de
        // Stripe en FacturaDirecta (serie ZA) a partir de `invoice.paid`.
        // v4: razón social y NIF ya están validados en el Customer, así que
        // Checkout solo pide la dirección completa (customer_update). Las
        // operaciones v2/v3 conservan su cuerpo exacto (clave idempotente).
        // El email lo fija Checkout en el Customer si no tiene uno. La moneda
        // (EUR) la garantiza la validación del precio.
        ...(vatTaxRate && zaltykoBillingDetails ? {
          billing_address_collection: "required" as const,
          customer_update: { address: "auto" as const },
        } : vatTaxRate ? {
          billing_address_collection: "required" as const,
          tax_id_collection: { enabled: true, required: "if_supported" as const },
          name_collection: { business: { enabled: true, optional: false } },
          customer_update: { address: "auto" as const, name: "auto" as const },
        } : {}),
        success_url: returnUrl,
        cancel_url: cancelUrl,
        integration_identifier: integrationIdentifier,
        metadata,
        subscription_data: qaEnvelope ? {
          metadata,
          billing_cycle_anchor: qaEnvelope.billingCycleAnchor,
          proration_behavior: "create_prorations",
        } : { metadata },
        ...(qaEnvelope ? { expires_at: qaEnvelope.expiresAt } : {}),
      },
      { idempotencyKey: operation.stripeIdempotencyKey }
    );
    const session = await stripe.checkout.sessions.retrieve(createdSession.id, {
      expand: ["line_items.data.price"],
    });
    if (session.id !== createdSession.id) throw providerUnavailable();
    const expiresAt = validateCheckoutSession(session, {
      config,
      operation,
      customerReference,
      priceReference: reservation.priceReference,
      requireOpen: true,
      qaEnvelope,
      vatQuote,
    });
    const checkoutUrl = validateCheckoutUrl(session.url);

    const [savedOperation] = await db
      .update(organizationSaasCheckoutOperations)
      .set({
        status: "open",
        checkoutSessionReference: session.id,
        sessionExpiresAt: expiresAt,
        leaseToken: null,
        leaseUntil: null,
        updatedAt: sql`now()`,
        lastErrorCode: null,
      })
      .where(
        and(
          eq(organizationSaasCheckoutOperations.id, operation.id),
          eq(organizationSaasCheckoutOperations.status, "creating_session"),
          eq(organizationSaasCheckoutOperations.leaseToken, leaseToken),
          eq(organizationSaasCheckoutOperations.fencingVersion, fencingVersion),
          sql`${organizationSaasCheckoutOperations.leaseUntil} > clock_timestamp()`
        )
      )
      .returning({ id: organizationSaasCheckoutOperations.id });
    if (!savedOperation) throw checkoutInProgress(operation.id);

    return {
      operationId: operation.id,
      checkoutUrl,
      expiresAt,
      status: "pending" as const,
      replayed: reservation.replayed,
    };
  } catch (error) {
    await db
      .update(organizationSaasCheckoutOperations)
      .set({
        status: "recovery_required",
        leaseToken: null,
        leaseUntil: null,
        lastErrorCode: "provider_unavailable",
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(organizationSaasCheckoutOperations.id, operation.id),
          inArray(organizationSaasCheckoutOperations.status, [
            "creating_customer",
            "creating_session",
          ]),
          eq(organizationSaasCheckoutOperations.leaseToken, leaseToken),
          eq(organizationSaasCheckoutOperations.fencingVersion, fencingVersion)
        )
      );
    if (error instanceof OperationalError) throw error;
    throw providerUnavailable();
  }
}

export async function createOwnerSaasPortal(input: {
  userId: string;
  organizationId: string;
  idempotencyKey: string;
}): Promise<{ portalUrl: string }> {
  const config = getSaasStripeConfig();
  if (!config) throw providerConfigUnavailable();
  if (!config.portalEnabled) {
    throw new OperationalError(
      "FEATURE_NOT_AVAILABLE",
      "La gestión de suscripciones todavía no está habilitada",
      503,
      { code: "BILLING_PORTAL_NOT_CONFIGURED" }
    );
  }
  const scope = await resolveSaasOwnerScope(input);
  const now = new Date();
  const portalTarget = await db.transaction(async (tx) => {
    // Portal access is a commercial recovery action. It does not grant
    // product entitlement and remains available after paid access expires.
    await resolveEffectiveOrganizationEntitlement(
      tx,
      scope.organizationId,
      now
    );
    const [entitlement] = await tx
      .select({
        source: organizationEntitlements.source,
        subscriptionId: organizationEntitlements.subscriptionId,
      })
      .from(organizationEntitlements)
      .where(eq(organizationEntitlements.organizationId, scope.organizationId))
      .limit(1);
    if (!entitlement?.subscriptionId) return null;
    const [subscription] = await tx
      .select()
      .from(organizationSaasSubscriptions)
      .where(
        and(
          eq(organizationSaasSubscriptions.id, entitlement.subscriptionId),
          eq(
            organizationSaasSubscriptions.organizationId,
            scope.organizationId
          ),
          eq(organizationSaasSubscriptions.environment, config.environment),
          eq(
            organizationSaasSubscriptions.providerAccountReference,
            config.providerAccountReference
          )
        )
      )
      .limit(1);
    if (!subscription) return null;
    if (!isPortalManageableSubscriptionStatus(subscription.providerStatus)) {
      return null;
    }
    const [customer] = await tx
      .select({
        customerReference: organizationSaasCustomers.customerReference,
      })
      .from(organizationSaasCustomers)
      .where(
        and(
          eq(
            organizationSaasCustomers.customerReference,
            subscription.customerReference
          ),
          eq(organizationSaasCustomers.organizationId, scope.organizationId),
          eq(organizationSaasCustomers.environment, config.environment),
          eq(
            organizationSaasCustomers.providerAccountReference,
            config.providerAccountReference
          ),
          eq(organizationSaasCustomers.status, "ready")
        )
      )
      .limit(1);
    return customer?.customerReference ?? null;
  });
  if (!portalTarget) {
    throw new OperationalError(
      "INVALID_STATE_TRANSITION",
      "La academia aún no tiene una suscripción que se pueda gestionar",
      409
    );
  }

  const key = `zaltyko-saas-portal-${hashPayload({
    organizationId: scope.organizationId,
    environment: config.environment,
    providerAccountReference: config.providerAccountReference,
    idempotencyKey: input.idempotencyKey,
  }).slice(0, 40)}`;
  try {
    const session = await createSaasStripeClient(
      config
    ).billingPortal.sessions.create(
      {
        customer: portalTarget,
        return_url: portalReturnUrl(scope.organizationId),
      },
      { idempotencyKey: key }
    );
    return { portalUrl: validatePortalUrl(session.url) };
  } catch (error) {
    if (error instanceof OperationalError) throw error;
    throw providerUnavailable();
  }
}

function addUtcCalendarMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDay));
  return result;
}

type CheckoutRequestVersion = 2 | 3 | 4 | 5;

function checkoutRequestHash(input: {
  organizationId: string;
  planCode: SelfServePlanCode;
  billingInterval: SaasBillingInterval;
  environment: "test" | "live";
  providerAccountReference: string;
  priceReference: string;
  extraLocationQuantity?: number;
}, requestVersion: CheckoutRequestVersion): string {
  return hashPayload({ ...input, requestVersion });
}

function hashPayload(value: Record<string, string | number>): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function stableIntegrationIdentifier(operationId: string): string {
  const digest = createHash("sha256").update(operationId).digest();
  // Stripe recommends an eight-letter suffix. Derive it from the durable
  // operation ID so every retry of the same Checkout keeps the exact payload.
  const suffix = Array.from(digest.subarray(0, 8), (value) =>
    String.fromCharCode(97 + (value % 26))
  ).join("");
  return `zaltyko_saas_${suffix}`;
}

function checkoutReturnUrl(
  organizationId: string,
  checkoutState: "confirming" | "cancelled"
): string {
  const url = new URL("/owner/subscription", getAppUrl());
  url.searchParams.set("organizationId", organizationId);
  url.searchParams.set("checkout", checkoutState);
  return url.toString();
}

function portalReturnUrl(organizationId: string): string {
  const url = new URL("/owner/subscription", getAppUrl());
  url.searchParams.set("organizationId", organizationId);
  return url.toString();
}

async function validateConfiguredPrice(
  stripe: Stripe,
  config: NonNullable<ReturnType<typeof getSaasStripeConfig>>,
  planCode: SelfServePlanCode,
  billingInterval: SaasBillingInterval,
  priceReference: string,
  allowLegacyAmount = false
): Promise<void> {
  const price = await stripe.prices.retrieve(priceReference);
  validatePriceShape(price as unknown as Record<string, unknown>, {
    config,
    planCode,
    billingInterval,
    priceReference,
    allowLegacyAmount,
  });
}

type AcceptedCheckoutTaxPlan = Extract<
  SaasCheckoutTaxPlan,
  { kind: "none" } | { kind: "es_vat_general" }
>;

/** Live necesita el Tax Rate de IVA; test conserva su recorrido sin él. */
function isCheckoutTaxConfigured(
  config: NonNullable<ReturnType<typeof getSaasStripeConfig>>
): boolean {
  return config.environment === "test" || Boolean(config.taxRates?.esVatGeneral);
}

/** Convierte el contrato fiscal en un rechazo sin efectos cuando no aplica. */
function acceptedCheckoutTaxPlan(
  config: NonNullable<ReturnType<typeof getSaasStripeConfig>>,
  scope: { organizationId: string; countryCode: string },
  taxTerritory: SpanishTaxTerritory | null | undefined
): AcceptedCheckoutTaxPlan {
  const plan = resolveSaasCheckoutTaxPlan({
    environment: config.environment,
    countryCode: scope.countryCode,
    taxTerritory,
    taxRateReference: config.taxRates?.esVatGeneral,
    frozenQaExperiment: isShortPaidQaOrganization(scope.organizationId),
  });
  switch (plan.kind) {
    case "none":
    case "es_vat_general":
      return plan;
    case "configuration_unavailable":
      throw providerConfigUnavailable();
    case "market_not_covered":
      throw saasMarketNotEnabled();
    case "territory_required":
      throw saasTaxTerritoryRequired();
    case "territory_not_covered":
      throw saasTaxTerritoryNotCovered();
  }
}

/** Toda contratación con IVA español exige la casilla de inicio inmediato. */
function assertImmediateStartConsent(
  plan: AcceptedCheckoutTaxPlan,
  consent: boolean | undefined
): void {
  if (plan.kind === "es_vat_general" && consent !== true) {
    throw new OperationalError(
      "FEATURE_NOT_AVAILABLE",
      "Marca la casilla de inicio inmediato del servicio antes de contratar",
      422,
      { code: "SAAS_IMMEDIATE_START_CONSENT_REQUIRED" }
    );
  }
}

/**
 * Con IVA español los datos de factura son obligatorios; sin él se aceptan
 * opcionalmente (Stripe test), pero un NIF enviado siempre debe ser válido.
 */
function acceptedBillingDetails(
  plan: AcceptedCheckoutTaxPlan,
  input: SaasCustomerBillingDetailsInput | null | undefined
): SaasCustomerBillingDetails | null {
  if (!input && plan.kind !== "es_vat_general") return null;
  const parsed = parseSaasCustomerBillingDetails(input);
  if (!parsed.ok) throw billingDetailsRejected(parsed.reason);
  return parsed.details;
}

/**
 * Deja en el Customer la razón social y exactamente un NIF `es_cif` con el
 * valor validado. Borra cualquier otro (por ejemplo, uno sin validar que
 * Checkout recogiera antes), porque la factura copia todos los del Customer.
 * Es repetible: si ya está, no crea otro.
 */
async function applyCustomerBillingDetails(
  stripe: Stripe,
  customerReference: string,
  details: SaasCustomerBillingDetails,
  email: string | null
): Promise<void> {
  await stripe.customers.update(customerReference, {
    name: details.legalName,
    ...(email ? { email } : {}),
  });
  const existing = await stripe.customers.listTaxIds(customerReference, { limit: 100 });
  let kept = false;
  for (const taxId of existing.data) {
    if (!kept && taxId.type === SPANISH_STRIPE_TAX_ID_TYPE && taxId.value === details.taxId) {
      kept = true;
      continue;
    }
    await stripe.customers.deleteTaxId(customerReference, taxId.id);
  }
  if (!kept) {
    await stripe.customers.createTaxId(customerReference, {
      type: SPANISH_STRIPE_TAX_ID_TYPE,
      value: details.taxId,
    });
  }
}

/**
 * Email de la cuenta del Owner para el Customer. Si no se puede leer o no
 * parece un email, se omite: Checkout lo pedirá, pero no se bloquea el pago.
 */
async function ownerCheckoutEmail(userId: string): Promise<string | null> {
  try {
    const email = await resolveOwnerAccountEmail(userId);
    return email && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)
      ? email
      : null;
  } catch {
    return null;
  }
}

/** El Tax Rate configurado debe ser el IVA español del 21 % exclusivo. */
async function validateConfiguredSpanishVatRate(
  stripe: Stripe,
  config: NonNullable<ReturnType<typeof getSaasStripeConfig>>,
  taxRateReference: string
): Promise<void> {
  const rate = (await stripe.taxRates.retrieve(taxRateReference)) as unknown as
    Record<string, unknown>;
  if (
    rate.id !== taxRateReference ||
    rate.active !== true ||
    rate.livemode !== (config.environment === "live") ||
    rate.inclusive !== false ||
    rate.percentage !== SPANISH_VAT_GENERAL_RATE_PERCENT ||
    rate.country !== "ES" ||
    rate.tax_type !== "vat"
  ) {
    throw providerUnavailable();
  }
}

function validateCheckoutSession(
  session: Stripe.Checkout.Session,
  input: {
    config: NonNullable<ReturnType<typeof getSaasStripeConfig>>;
    operation: typeof organizationSaasCheckoutOperations.$inferSelect;
    customerReference: string | null;
    priceReference: string;
    requireOpen: boolean;
    qaEnvelope?: ShortPaidCheckoutEnvelope | null;
    /** Si se aplicó IVA, la sesión debe cobrar exactamente base + cuota. */
    vatQuote?: SpanishVatQuote | null;
  }
): Date {
  const { config, operation, customerReference, priceReference, requireOpen } =
    input;
  const metadata = (session.metadata ?? {}) as Record<string, string | null>;
  if (
    !customerReference ||
    session.mode !== "subscription" ||
    stringId(session.customer) !== customerReference ||
    session.livemode !== (config.environment === "live") ||
    metadata.zaltyko_saas !== "true" ||
    metadata.organization_saas_checkout_operation_id !== operation.id ||
    metadata.organization_id !== operation.organizationId ||
    metadata.plan_code !== operation.planCode ||
    metadata.billing_interval !== operation.billingInterval ||
    metadata.provider_account_reference !== config.providerAccountReference ||
    metadata.environment !== config.environment ||
    (operation.checkoutSessionReference !== null &&
      session.id !== operation.checkoutSessionReference) ||
    (requireOpen && session.status !== "open")
  ) {
    throw providerUnavailable();
  }

  const expiresAt = new Date((session.expires_at ?? 0) * 1000);
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= 0) {
    throw providerUnavailable();
  }
  if (input.qaEnvelope && session.expires_at !== input.qaEnvelope.expiresAt) {
    throw providerUnavailable();
  }

  const lineItems = session.line_items?.data as
    Array<Record<string, unknown>> | undefined;
  const extraLocationQuantity = operation.extraLocationQuantity ?? 0;
  const expectedLineCount = extraLocationQuantity > 0 ? 2 : 1;
  if (!lineItems || lineItems.length !== expectedLineCount || lineItems[0]?.quantity !== 1) {
    throw providerUnavailable();
  }
  const price = lineItems[0]?.price;
  if (typeof price !== "object" || price === null) {
    throw providerUnavailable();
  }
  validatePriceShape(price as Record<string, unknown>, {
    config,
    planCode: operation.planCode as SelfServePlanCode,
    billingInterval: operation.billingInterval as SaasBillingInterval,
    priceReference,
    allowLegacyAmount: Boolean(input.qaEnvelope),
  });
  if (operation.extraLocationQuantity > 0) {
    const locationPrice = lineItems[1]?.price;
    if (typeof locationPrice !== "object" || locationPrice === null ||
        lineItems[1]?.quantity !== extraLocationQuantity) throw providerUnavailable();
    const recurring = (locationPrice as Record<string, unknown>).recurring as { interval?: unknown; interval_count?: unknown } | null | undefined;
    if ((locationPrice as Record<string, unknown>).id !== priceForLocation(config, operation.billingInterval) ||
        (locationPrice as Record<string, unknown>).unit_amount !==
          SAAS_LOCATION_PRICE_EUR_CENTS[operation.billingInterval as SaasBillingInterval] ||
        recurring?.interval !== operation.billingInterval || recurring.interval_count !== 1 ||
        (locationPrice as Record<string, unknown>).currency !== "eur" ||
        (locationPrice as Record<string, unknown>).active !== true ||
        (locationPrice as Record<string, unknown>).livemode !== (config.environment === "live")) {
      throw providerUnavailable();
    }
  }
  if (input.vatQuote && !checkoutSessionMatchesSpanishVat(session, input.vatQuote)) {
    throw providerUnavailable();
  }
  return expiresAt;
}

function validatePriceShape(
  price: Record<string, unknown>,
  input: {
    config: NonNullable<ReturnType<typeof getSaasStripeConfig>>;
    planCode: SelfServePlanCode;
    billingInterval: SaasBillingInterval;
    priceReference: string;
    allowLegacyAmount?: boolean;
  }
): void {
  const recurring = price.recurring as
    { interval?: unknown; interval_count?: unknown } | null | undefined;
  if (
    price.id !== input.priceReference ||
    price.active !== true ||
    price.livemode !== (input.config.environment === "live") ||
    price.currency !== "eur" ||
    price.type !== "recurring" ||
    recurring?.interval !== input.billingInterval ||
    recurring.interval_count !== 1 ||
    price.unit_amount !== (input.allowLegacyAmount && input.planCode === "starter"
      ? input.billingInterval === "month" ? 1900 : 19000
      : expectedUnitAmount(input.planCode, input.billingInterval))
  ) {
    throw providerUnavailable();
  }
}

function expectedUnitAmount(
  planCode: SelfServePlanCode,
  billingInterval: SaasBillingInterval
): number {
  if (planCode === "starter") return billingInterval === "month" ? 2397 : 23967;
  return billingInterval === "month" ? 4900 : 49000;
}

function isPortalManageableSubscriptionStatus(status: string): boolean {
  return [
    "active",
    "past_due",
    "unpaid",
    "incomplete",
    "trialing",
    "paused",
    "canceled",
  ].includes(status);
}

function stringId(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "id" in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function validatePortalUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "billing.stripe.com"
    ) {
      throw providerUnavailable();
    }
    return parsed.toString();
  } catch (error) {
    if (error instanceof OperationalError) throw error;
    throw providerUnavailable();
  }
}

function validateCheckoutUrl(url: string | null): string {
  if (!url) throw providerUnavailable();
  try {
    const parsed = new URL(url);
    if (
      parsed.origin !== "https://checkout.stripe.com" ||
      parsed.username !== "" || parsed.password !== ""
    ) {
      throw providerUnavailable();
    }
    return parsed.toString();
  } catch (error) {
    if (error instanceof OperationalError) throw error;
    throw providerUnavailable();
  }
}

function checkoutExpired(operationId: string): OperationalError {
  return new OperationalError(
    "INVALID_STATE_TRANSITION",
    "El pago ha caducado; empieza de nuevo",
    409,
    { operationId, code: "CHECKOUT_EXPIRED" }
  );
}

function checkoutInProgress(operationId: string): OperationalError {
  return new OperationalError(
    "INVALID_STATE_TRANSITION",
    "Ya hay un pago en curso",
    409,
    { operationId, code: "CHECKOUT_IN_PROGRESS" }
  );
}

function checkoutFailed(operationId: string): OperationalError {
  return new OperationalError(
    "INVALID_STATE_TRANSITION",
    "El intento anterior terminó sin completar el pago",
    409,
    { operationId, code: "CHECKOUT_FAILED" }
  );
}

function checkoutRecoveryRequired(operationId: string): OperationalError {
  return new OperationalError(
    "INVALID_STATE_TRANSITION",
    "No se puede reintentar el pago automáticamente; hace falta revisarlo",
    409,
    { operationId, code: "CHECKOUT_RECOVERY_REQUIRED" }
  );
}

function subscriptionAlreadyExists(): OperationalError {
  return new OperationalError(
    "INVALID_STATE_TRANSITION",
    "La academia ya tiene una suscripción o un plan de pago",
    409,
    { code: "SUBSCRIPTION_ALREADY_EXISTS" }
  );
}

function providerConfigUnavailable(): OperationalError {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    "La contratación SaaS no está configurada para este entorno",
    503,
    { code: "BILLING_CONFIGURATION_UNAVAILABLE" }
  );
}

function billingDetailsRejected(reason: SaasBillingDetailsRejection): OperationalError {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    SAAS_BILLING_DETAILS_MESSAGES[reason],
    422,
    { code: SAAS_BILLING_DETAILS_ERROR_CODES[reason] }
  );
}

function saasTaxTerritoryRequired(): OperationalError {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    "Indica el territorio fiscal de la academia antes de contratar",
    422,
    { code: "SAAS_TAX_TERRITORY_REQUIRED" }
  );
}

function saasTaxTerritoryNotCovered(): OperationalError {
  return new OperationalError(
    "FORBIDDEN",
    "La contratación de pago no está disponible para academias con sede fiscal en Canarias, Ceuta o Melilla",
    403,
    { code: "SAAS_TAX_TERRITORY_NOT_COVERED" }
  );
}

function saasMarketNotEnabled(): OperationalError {
  return new OperationalError(
    "FORBIDDEN",
    "La contratación SaaS no está habilitada para el país de esta academia",
    403,
    { code: "SAAS_MARKET_NOT_ENABLED" }
  );
}

function providerUnavailable(): OperationalError {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    "El proveedor de facturación no está disponible; la operación quedó protegida para reintento",
    503,
    { code: "BILLING_PROVIDER_UNAVAILABLE" }
  );
}

function schemaUnavailable(): OperationalError {
  return new OperationalError(
    "FEATURE_NOT_AVAILABLE",
    "El esquema de facturación SaaS aún no está disponible",
    503,
    { code: "BILLING_SCHEMA_UNAVAILABLE" }
  );
}
