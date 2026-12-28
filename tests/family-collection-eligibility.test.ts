import {
  evaluateCollectionEligibility,
  type CollectionEligibilityInput,
} from "@/modules/billing/domain/collection-eligibility";
import {
  evaluateAutomaticCollectionPlanEligibility,
  type EntitlementSnapshot,
  type SaasSubscriptionProjection,
} from "@/modules/billing/domain/plan-eligibility";

const now = new Date("2026-10-13T12:00:00.000Z");

function paidEntitlement(
  overrides: Partial<EntitlementSnapshot> = {}
): EntitlementSnapshot {
  return {
    organizationId: "org-a",
    planCode: "growth",
    revision: 4,
    source: "stripe_subscription",
    sourceReference: "evt_synthetic_004",
    subscriptionId: "sub-projection-a",
    effectiveFrom: "2026-10-01T12:00:00.000Z",
    effectiveUntil: "2026-11-13T12:00:00.000Z",
    ...overrides,
  };
}

function paidSubscription(
  overrides: Partial<SaasSubscriptionProjection> = {}
): SaasSubscriptionProjection {
  return {
    id: "sub-projection-a",
    organizationId: "org-a",
    provider: "stripe",
    environment: "test",
    providerAccountReference: "acct_synthetic",
    subscriptionReference: "sub_synthetic",
    planCode: "growth",
    providerStatus: "active",
    currentPeriodStartedAt: "2026-10-01T12:00:00.000Z",
    currentPeriodEndsAt: "2026-11-13T12:00:00.000Z",
    ...overrides,
  };
}

function eligibleInput(): CollectionEligibilityInput {
  return {
    organization: { id: "org-a", status: "active" },
    entitlement: paidEntitlement(),
    subscription: paidSubscription(),
    preference: {
      organizationId: "org-a",
      familyId: "family-a",
      requestedMode: "automatic",
      entitlementRevision: 4,
    },
    charge: {
      organizationId: "org-a",
      familyId: "family-a",
      familyPayerId: "payer-a",
      collectionMode: "automatic",
    },
    processorEnvironment: "test",
    providerAccount: {
      id: "provider-account-a",
      organizationId: "org-a",
      processor: "stripe",
      environment: "test",
      accountsApiGeneration: 2,
      chargeModel: "direct",
      status: "active",
      cardPaymentsCapabilityStatus: "active",
    },
    authorization: {
      organizationId: "org-a",
      familyId: "family-a",
      familyPayerId: "payer-a",
      paymentProviderAccountId: "provider-account-a",
      status: "active",
      consentVersion: "consent-v1",
      consentEvidenceReference: "synthetic-consent-object-ref",
      consentEvidenceSha256: "a".repeat(64),
      consentedAt: "2026-10-01T10:00:00.000Z",
      consentedByGuardianId: "guardian-a",
      validUntil: null,
      revokedAt: null,
    },
    runtimeEnabled: true,
    now,
  };
}

describe("SaaS automatic-collection entitlement", () => {
  it.each([
    ["missing entitlement", null, paidSubscription(), "entitlement_missing"],
    [
      "Free entitlement",
      paidEntitlement({
        planCode: "free",
        source: "bootstrap",
        subscriptionId: null,
      }),
      null,
      "paid_plan_required",
    ],
    [
      "future entitlement",
      paidEntitlement({ effectiveFrom: "2026-10-14T12:00:00.000Z" }),
      paidSubscription(),
      "entitlement_not_effective",
    ],
    [
      "entitlement end boundary",
      paidEntitlement({ effectiveUntil: now }),
      paidSubscription(),
      "entitlement_not_effective",
    ],
    [
      "trial subscription",
      paidEntitlement(),
      paidSubscription({ providerStatus: "trialing" }),
      "subscription_not_active",
    ],
    [
      "past-due subscription",
      paidEntitlement(),
      paidSubscription({ providerStatus: "past_due" }),
      "subscription_not_active",
    ],
    [
      "mismatched subscription id",
      paidEntitlement(),
      paidSubscription({ id: "another-projection" }),
      "subscription_mismatch",
    ],
    [
      "mismatched plan",
      paidEntitlement(),
      paidSubscription({ planCode: "starter" }),
      "subscription_mismatch",
    ],
    [
      "period end boundary",
      paidEntitlement(),
      paidSubscription({ currentPeriodEndsAt: now }),
      "subscription_period_not_current",
    ],
  ] as const)("denies %s", (_label, entitlement, subscription, reason) => {
    expect(
      evaluateAutomaticCollectionPlanEligibility({
        organizationId: "org-a",
        entitlement,
        subscription,
        now,
      })
    ).toEqual({ eligible: false, reason });
  });

  describe("renewal margin", () => {
    const ended = { effectiveUntil: now };
    const evaluate = (overrides: Partial<SaasSubscriptionProjection>, at: Date | string = now) =>
      evaluateAutomaticCollectionPlanEligibility({
        organizationId: "org-a",
        entitlement: paidEntitlement(ended),
        subscription: paidSubscription({ currentPeriodEndsAt: now, cancelAtPeriodEnd: false, ...overrides }),
        now: new Date(at),
      });

    it("keeps collecting while the club's own renewal is being charged", () => {
      expect(evaluate({})).toMatchObject({ eligible: true });
      const day = 24 * 60 * 60 * 1000;
      expect(evaluate({}, new Date(new Date(now).getTime() + 7 * day - 1))).toMatchObject({ eligible: true });
      expect(evaluate({}, new Date(new Date(now).getTime() + 7 * day))).toEqual({ eligible: false, reason: "entitlement_not_effective" });
    });

    it("stops on the day for a club that cancelled, and for one that owes a payment", () => {
      expect(evaluate({ cancelAtPeriodEnd: true })).toEqual({ eligible: false, reason: "entitlement_not_effective" });
      expect(evaluate({ providerStatus: "past_due" })).toEqual({ eligible: false, reason: "subscription_not_active" });
    });
  });

  it("allows an in-window paid contract without inventing a Stripe subscription", () => {
    expect(
      evaluateAutomaticCollectionPlanEligibility({
        organizationId: "org-a",
        entitlement: paidEntitlement({
          source: "contract",
          subscriptionId: null,
        }),
        subscription: null,
        now,
      })
    ).toEqual({ eligible: true, reason: null, entitlementRevision: 4 });
  });
});

describe("family automatic-collection execution gates", () => {
  it("allows only a current paid family preference with matching payer evidence and released runtime", () => {
    expect(evaluateCollectionEligibility(eligibleInput())).toEqual({
      eligible: true,
      reason: null,
    });
  });

  // Academia operativa = en prueba o activa (arreglo del 17-11-2026): toda
  // academia nace `trial` y nada la pasa a `active`.
  it("allows an academy in trial with a current paid plan", () => {
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        organization: { id: "org-a", status: "trial" },
      })
    ).toEqual({ eligible: true, reason: null });
  });

  it("allows an academy in trial with a current paid contract", () => {
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        organization: { id: "org-a", status: "trial" },
        entitlement: paidEntitlement({
          source: "contract",
          sourceReference: "contract:org-a",
          subscriptionId: null,
        }),
        subscription: null,
      })
    ).toEqual({ eligible: true, reason: null });
  });

  it("the payment rule is still the plan's alone: an academy in trial needs a current paid plan", () => {
    const trial = { id: "org-a", status: "trial" as const };
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        organization: trial,
        entitlement: paidEntitlement({
          planCode: "free",
          source: "bootstrap",
          sourceReference: "bootstrap:org-a",
          subscriptionId: null,
          effectiveUntil: null,
        }),
        subscription: null,
      })
    ).toEqual({ eligible: false, reason: "paid_plan_required" });
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        organization: trial,
        subscription: paidSubscription({ providerStatus: "trialing" }),
      })
    ).toEqual({ eligible: false, reason: "subscription_not_active" });
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        organization: trial,
        entitlement: null,
      })
    ).toEqual({ eligible: false, reason: "entitlement_missing" });
  });

  it.each([
    [
      "suspended academy",
      { organization: { id: "org-a", status: "suspended" as const } },
      "organization_not_active",
    ],
    [
      "closed academy",
      { organization: { id: "org-a", status: "closed" as const } },
      "organization_not_active",
    ],
    [
      "manual family preference",
      {
        preference: {
          ...eligibleInput().preference,
          requestedMode: "manual" as const,
        },
      },
      "preference_manual",
    ],
    [
      "preference belongs to a prior entitlement revision",
      {
        preference: {
          ...eligibleInput().preference,
          entitlementRevision: 3,
        },
      },
      "preference_entitlement_stale",
    ],
    [
      "old manual charge",
      {
        charge: {
          ...eligibleInput().charge,
          collectionMode: "manual" as const,
        },
      },
      "charge_manual",
    ],
    [
      "payment account missing",
      { providerAccount: null },
      "provider_not_ready",
    ],
    [
      "payment account belongs to another organization",
      {
        providerAccount: {
          ...eligibleInput().providerAccount!,
          organizationId: "org-b",
        },
      },
      "provider_scope_mismatch",
    ],
    [
      "test account cannot run in live environment",
      { processorEnvironment: "live" as const },
      "provider_environment_mismatch",
    ],
    [
      "legacy account API generation",
      {
        providerAccount: {
          ...eligibleInput().providerAccount!,
          accountsApiGeneration: 1,
        },
      },
      "provider_api_generation_unsupported",
    ],
    [
      "unsupported destination charge account",
      {
        providerAccount: {
          ...eligibleInput().providerAccount!,
          chargeModel: "destination",
        },
      },
      "provider_charge_model_unsupported",
    ],
    [
      "inactive card payments capability",
      {
        providerAccount: {
          ...eligibleInput().providerAccount!,
          cardPaymentsCapabilityStatus: "pending",
        },
      },
      "provider_not_ready",
    ],
    [
      "authorization points at another connected account",
      {
        authorization: {
          ...eligibleInput().authorization!,
          paymentProviderAccountId: "provider-account-b",
        },
      },
      "authorization_provider_mismatch",
    ],
    ["missing payer authorization", { authorization: null }, "authorization_missing"],
    [
      "revoked authorization",
      {
        authorization: {
          ...eligibleInput().authorization!,
          status: "revoked" as const,
          revokedAt: now,
        },
      },
      "authorization_inactive",
    ],
    [
      "missing consent evidence",
      {
        authorization: {
          ...eligibleInput().authorization!,
          consentEvidenceSha256: null,
        },
      },
      "consent_incomplete",
    ],
    ["runtime not released", { runtimeEnabled: false }, "automation_not_released"],
  ] as const)("fails closed for %s", (_label, overrides, reason) => {
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        ...overrides,
      } as CollectionEligibilityInput)
    ).toEqual({ eligible: false, reason });
  });

  // Cobro automático (Fase 3): una renovación del plan (otra factura y otro
  // periodo con el mismo plan y suscripción) no invalida la preferencia; un
  // cambio real del plan después de guardarla, sí.
  describe("plan change revision", () => {
    const renewed = () => ({
      ...eligibleInput(),
      entitlement: paidEntitlement({ revision: 6, sourceReference: "stripe-invoice:in_synthetic_006" }),
    });

    it("keeps a preference saved before routine renewals", () => {
      expect(
        evaluateCollectionEligibility({ ...renewed(), planChangeRevision: 4 })
      ).toEqual({ eligible: true, reason: null });
    });

    it("keeps a preference saved after the last real plan change", () => {
      expect(
        evaluateCollectionEligibility({
          ...renewed(),
          preference: { ...eligibleInput().preference, entitlementRevision: 5 },
          planChangeRevision: 4,
        })
      ).toEqual({ eligible: true, reason: null });
    });

    it("rejects a preference saved before a real plan change", () => {
      expect(
        evaluateCollectionEligibility({ ...renewed(), planChangeRevision: 5 })
      ).toEqual({ eligible: false, reason: "preference_entitlement_stale" });
    });

    it("rejects a preference from a revision newer than the current one", () => {
      expect(
        evaluateCollectionEligibility({
          ...eligibleInput(),
          preference: { ...eligibleInput().preference, entitlementRevision: 5 },
          planChangeRevision: 1,
        })
      ).toEqual({ eligible: false, reason: "preference_entitlement_stale" });
    });

    it.each([
      ["missing", undefined],
      ["null", null],
      ["after the current revision", 7],
      ["not positive", 0],
    ])("requires the exact current revision when the change revision is %s", (_label, change) => {
      expect(
        evaluateCollectionEligibility({ ...renewed(), planChangeRevision: change })
      ).toEqual({ eligible: false, reason: "preference_entitlement_stale" });
      expect(
        evaluateCollectionEligibility({
          ...renewed(),
          preference: { ...eligibleInput().preference, entitlementRevision: 6 },
          planChangeRevision: change,
        })
      ).toEqual({ eligible: true, reason: null });
    });

    it("rejects a preference without revision", () => {
      expect(
        evaluateCollectionEligibility({
          ...renewed(),
          preference: { ...eligibleInput().preference, entitlementRevision: null },
          planChangeRevision: 4,
        })
      ).toEqual({ eligible: false, reason: "preference_entitlement_stale" });
    });
  });

  it("rejects cross-tenant and cross-family preference or charge context", () => {
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        preference: { ...eligibleInput().preference, familyId: "family-b" },
      })
    ).toEqual({ eligible: false, reason: "charge_scope_mismatch" });
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        charge: { ...eligibleInput().charge, organizationId: "org-b" },
      })
    ).toEqual({ eligible: false, reason: "charge_scope_mismatch" });
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        authorization: {
          ...eligibleInput().authorization!,
          familyPayerId: "another-payer",
        },
      })
    ).toEqual({ eligible: false, reason: "authorization_scope_mismatch" });
    expect(
      evaluateCollectionEligibility({
        ...eligibleInput(),
        providerAccount: {
          ...eligibleInput().providerAccount!,
          organizationId: "org-b",
        },
      })
    ).toEqual({ eligible: false, reason: "provider_scope_mismatch" });
  });
});
