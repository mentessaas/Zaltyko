"use client";

import { ownerUi } from "./owner-ui";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePendingCommandExitWarning } from "./use-pending-command-exit-warning";
import { isCheckoutSessionUrl, isPortalSessionUrl } from "./owner-saas-session-url";
import { isSaasTimestamp } from "./owner-saas-timestamp";
import { OwnerContractWithdrawal } from "./OwnerContractWithdrawal";
import { OwnerPlanUsage } from "./OwnerPlanUsage";
import { decodeOwnerSaasBillingSnapshot } from "./owner-saas-billing-response";
import { isDefinitiveSaasCommandRejection } from "./owner-saas-command-rejection";
import { clearStoredSaasCommand, persistStoredSaasCommand, readStoredSaasCommand, saasCommandStorageKey } from "./owner-saas-pending-command";
import {
  formatSaasAccessDate as formatDate,
  saasPaymentNotice,
} from "./owner-saas-presentation";

import {
  formatPlanAmount,
  PRODUCT_PLAN_BY_CODE,
  getProductPlanPublicName,
} from "@/lib/plans/catalog";
import {
  isSpanishTaxTerritoryCheckoutCovered,
  SPANISH_TAX_TERRITORIES,
  SPANISH_TAX_TERRITORY_LABELS,
  spanishTaxTerritoryCheckoutNotice,
  type SpanishTaxTerritory,
} from "@/modules/organizations/domain/commercial-market-capabilities";
import {
  formatEuroCentsExact,
  quoteSpanishVat,
  SPANISH_VAT_GENERAL_RATE_PERCENT,
} from "@/modules/saas-billing/domain/spanish-vat";
import { IMMEDIATE_START_CONSENT_TEXT } from "@/modules/saas-billing/domain/immediate-start-consent";
import {
  checkBillingLegalName,
  checkBillingTaxId,
  SAAS_BILLING_DETAILS_MESSAGES,
  SAAS_BILLING_LEGAL_NAME_MAX_LENGTH,
} from "@/modules/saas-billing/domain/customer-billing-details";

import type {
  OwnerSaasBillingInterval,
  OwnerSaasBillingSnapshot,
  OwnerSaasCheckoutResult,
  OwnerSaasPlanCode,
  OwnerSaasPortalResult,
  OwnerSaasTrialResult,
} from "./owner-saas-billing-types";

const useCommittedLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

type LoadState =
  | { organizationId: string; status: "loading" }
  | { organizationId: string; status: "ready" }
  | { organizationId: string; status: "error"; message: string };

type PendingCheckout = OwnerSaasCheckoutResult & { organizationId: string };
type PendingPortal = OwnerSaasPortalResult & { organizationId: string };
type ActionMessage = { organizationId: string; message: string };
type RequestIntent = {
  key: string;
  storageKey: string;
  body: Record<string, unknown>;
  serializedBody: string;
  hasPriorAttempt: boolean;
};
type PendingCommand = {
  organizationId: string;
  action: "checkout" | "portal" | "trial";
  planCode?: "starter" | "growth";
  intent: RequestIntent;
};
class SaasCommandError extends Error {
  constructor(message: string, readonly definitive: boolean) { super(message); }
}

const CHECKOUT_ENDPOINT = "/api/v1/owner/saas/checkout";
const PORTAL_ENDPOINT = "/api/v1/owner/saas/portal";
const TRIAL_ENDPOINT = "/api/v1/owner/saas/trial/start";
const BILLING_ENDPOINT = "/api/v1/owner/saas/billing";

function responseData<T>(payload: unknown): T | null {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("ok" in payload) ||
    (payload as { ok?: unknown }).ok !== true ||
    !("data" in payload)
  ) {
    return null;
  }
  return (payload as { data: T }).data;
}

function responseCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  if ("code" in payload && typeof payload.code === "string") {
    return payload.code;
  }
  if ("error" in payload && typeof payload.error === "string") return payload.error;
  if ("error" in payload && payload.error && typeof payload.error === "object") {
    const error = payload.error as Record<string, unknown>;
    if (typeof error.code === "string") return error.code;
  }
  return undefined;
}

function apiErrorMessage(payload: unknown, fallback: string): string {
  const code = responseCode(payload);
  const known: Record<string, string> = {
    UNAUTHENTICATED: "Tu sesión ha caducado. Vuelve a iniciar sesión.",
    FORBIDDEN: "Tu cuenta no tiene permiso para gestionar el plan de esta academia.",
    ORGANIZATION_NOT_FOUND: "No hemos encontrado esta academia o no tienes acceso.",
    VALIDATION_ERROR: "No se ha podido validar la solicitud. Actualiza la página y vuelve a intentarlo.",
    IDEMPOTENCY_CONFLICT: "Tu solicitud anterior sigue en marcha. Actualiza antes de empezar otra.",
    SUBSCRIPTION_ALREADY_EXISTS: "La academia ya tiene una suscripción. Actualiza el estado o abre el portal de facturación.",
    CHECKOUT_IN_PROGRESS: "Hay un pago pendiente. Actualiza antes de empezar otro.",
    CHECKOUT_EXPIRED: "El enlace de pago ha caducado. Actualiza el estado antes de iniciar otro intento.",
    TRIAL_NOT_ELIGIBLE: "Esta academia no puede iniciar otro periodo de prueba.",
    PLAN_NOT_SELF_SERVE: "Este plan requiere acompañamiento de Zaltyko.",
    BILLING_CONFIGURATION_UNAVAILABLE: "La contratación no está disponible ahora. El plan actual no ha cambiado.",
    SAAS_TAX_TERRITORY_REQUIRED: "Indica la sede fiscal de la academia antes de contratar. El plan actual no ha cambiado.",
    SAAS_TAX_TERRITORY_NOT_COVERED: "La contratación de pago no está disponible para academias con sede fiscal en Canarias, Ceuta o Melilla. El plan actual no ha cambiado.",
    SAAS_IMMEDIATE_START_CONSENT_REQUIRED: "Marca la casilla de inicio inmediato del servicio antes de contratar. El plan actual no ha cambiado.",
    BILLING_PROVIDER_UNAVAILABLE: "No hemos podido conectar con el proveedor de pagos. El plan actual no ha cambiado.",
    RATE_LIMITED: "Has realizado varias solicitudes seguidas. Espera un momento y vuelve a intentarlo.",
    RATE_LIMIT_EXCEEDED: "Has realizado varias solicitudes seguidas. Espera un momento y vuelve a intentarlo.",
  };
  return (code && known[code]) || fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isCheckoutResult(value: unknown): value is OwnerSaasCheckoutResult {
  return (
    isRecord(value) &&
    typeof value.operationId === "string" && value.operationId.trim().length > 0 &&
    typeof value.checkoutUrl === "string" &&
    isSaasTimestamp(value.expiresAt) &&
    value.status === "pending"
  );
}

function isPortalResult(value: unknown): value is OwnerSaasPortalResult {
  return isRecord(value) && typeof value.portalUrl === "string";
}

function isTrialResult(value: unknown): value is OwnerSaasTrialResult {
  return (
    isRecord(value) &&
    typeof value.trialId === "string" && value.trialId.trim().length > 0 &&
    isSaasTimestamp(value.startsAt) && isSaasTimestamp(value.endsAt) &&
    Date.parse(value.endsAt) > Date.parse(value.startsAt) &&
    value.planCode === "starter" &&
    typeof value.entitlementRevision === "number" && Number.isSafeInteger(value.entitlementRevision)
    && value.entitlementRevision > 0
  );
}

function planLabel(code: OwnerSaasPlanCode): string {
  if (code === "starter" || code === "growth") return "Club";
  return getProductPlanPublicName(code);
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    trial: "Prueba de Club",
    stripe_subscription: "Suscripción",
    bootstrap: "Plan inicial",
    contract: "Meses gratis",
  };
  return labels[source] ?? "Acceso vigente";
}

function subscriptionStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    active: "Activa",
    trialing: "Prueba activa",
    past_due: "Pago pendiente de resolver",
    incomplete: "Contratación pendiente",
    incomplete_expired: "Contratación caducada",
    canceled: "Finalizada",
    unpaid: "Pago sin resolver",
    paused: "Pausada",
  };
  return labels[status] ?? "Estado en revisión";
}

function isReadySyncStatus(status: string): boolean {
  return ["current", "ready", "synced", "synchronized"].includes(
    status.trim().toLowerCase()
  );
}

function syncStatusPresentation(status: string): {
  title: string;
  message: string;
  actionLabel: string;
} {
  const normalized = status.trim().toLowerCase();
  const accessCopy =
    "Sigues con tu plan actual. El plan nuevo se activa cuando se confirme el pago.";
  const presentations: Record<
    string,
    { title: string; message: string; actionLabel: string }
  > = {
    requested: {
      title: "Solicitud de pago registrada",
      message: `La operación está registrada. ${accessCopy}`,
      actionLabel: "Solicitud en curso",
    },
    creating_customer: {
      title: "Preparando la facturación",
      message: `Estamos preparando la facturación. ${accessCopy}`,
      actionLabel: "Preparando facturación",
    },
    creating_session: {
      title: "Preparando el pago",
      message: `Estamos preparando el pago. ${accessCopy}`,
      actionLabel: "Preparando pago",
    },
    open: {
      title: "Pago pendiente",
      message: `Hay un pago abierto sin confirmar. ${accessCopy} Actualiza antes de empezar otro.`,
      actionLabel: "Pago pendiente",
    },
    recovery_required: {
      title: "La operación necesita revisión",
      message: `No se reintentará automáticamente. No inicies otra compra mientras esta operación siga pendiente; contacta con soporte para revisarla. ${accessCopy}`,
      actionLabel: "Revisión necesaria",
    },
    quarantined: {
      title: "Notificación de facturación en revisión",
      message: `Una notificación de facturación no se ha podido conciliar. ${accessCopy} No inicies otra compra hasta que se revise la operación.`,
      actionLabel: "Revisión necesaria",
    },
    unavailable: {
      title: "Facturación no disponible",
      message: "Ahora no podemos gestionar tu plan. Esto no significa que haya un pago pendiente. Sigues con tu plan actual.",
      actionLabel: "No disponible ahora",
    },
  };
  const known = presentations[normalized];
  if (known) return known;

  if (normalized.includes("reconcil")) {
    return {
      title: "Conciliación pendiente",
      message: `Estamos revisando una operación. ${accessCopy}`,
      actionLabel: "Revisión necesaria",
    };
  }
  if (normalized.includes("pending") || normalized.includes("processing")) {
    return {
      title: "Operación pendiente",
      message: `Hay una operación en curso. ${accessCopy} Actualiza el estado antes de iniciar otra operación.`,
      actionLabel: "Operación pendiente",
    };
  }
  if (normalized.includes("fail") || normalized.includes("error")) {
    return {
      title: "No pudimos confirmar tu plan",
      message: `No se ha podido confirmar el último cambio. ${accessCopy}`,
      actionLabel: "Revisión necesaria",
    };
  }
  return {
    title: "Estado de facturación en revisión",
    message: `No hemos podido confirmar el estado de facturación. ${accessCopy} Actualiza el estado antes de iniciar otra operación.`,
    actionLabel: "Revisión necesaria",
  };
}

function formatPrice(code: "starter" | "growth", interval: OwnerSaasBillingInterval) {
  const product = PRODUCT_PLAN_BY_CODE.club;
  const cents =
    interval === "year" ? product.annualPriceEurCents : product.priceEurCents;
  return cents === undefined ? null : formatPlanAmount(cents);
}

/** Total con el IVA general (21 %) para Península y Baleares. */
function formatPriceWithVat(code: "starter" | "growth", interval: OwnerSaasBillingInterval) {
  const product = PRODUCT_PLAN_BY_CODE.club;
  const cents =
    interval === "year" ? product.annualPriceEurCents : product.priceEurCents;
  return cents === undefined
    ? null
    : formatEuroCentsExact(quoteSpanishVat(cents).totalCents);
}

function priceSubtitle(
  code: "starter" | "growth",
  interval: OwnerSaasBillingInterval
) {
  if (interval === "month") return "al mes";
  const annual = formatPrice(code, "year");
  return annual ? "al año, pago anual" : "al año";
}

export function OwnerSaasBillingManager({
  organizationId,
  organizationName,
  marketNotice = null,
  taxTerritoryRequired = false,
}: {
  organizationId: string;
  organizationName: string;
  /** Aviso del servidor cuando la contratación no está abierta en el país de la academia. */
  marketNotice?: string | null;
  /**
   * Academia de España: se pide la sede fiscal y se muestran los importes con
   * IVA. Solo Península y Baleares pueden contratar (IVA general del 21 %).
   */
  taxTerritoryRequired?: boolean;
}) {
  const activeOrganizationIdRef = useRef(organizationId);
  useCommittedLayoutEffect(() => {
    activeOrganizationIdRef.current = organizationId;
  }, [organizationId]);
  const [snapshot, setSnapshot] = useState<OwnerSaasBillingSnapshot | null>(null);
  const [loadState, setLoadState] = useState<LoadState>({
    organizationId,
    status: "loading",
  });
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [interval, setInterval] = useState<OwnerSaasBillingInterval>("month");
  const [taxTerritory, setTaxTerritory] = useState<SpanishTaxTerritory | null>(null);
  const [immediateStartConsent, setImmediateStartConsent] = useState(false);
  // Datos de la factura (academias de España): se validan aquí para avisar
  // pronto y otra vez en el servidor antes de abrir Checkout.
  const [billingLegalName, setBillingLegalName] = useState("");
  const [billingTaxId, setBillingTaxId] = useState("");
  const [billingTouched, setBillingTouched] = useState({ legalName: false, taxId: false });
  const billingLegalNameCheck = checkBillingLegalName(billingLegalName);
  const billingTaxIdCheck = checkBillingTaxId(billingTaxId);
  const billingLegalNameError =
    taxTerritoryRequired && billingTouched.legalName && !billingLegalNameCheck.ok
      ? SAAS_BILLING_DETAILS_MESSAGES[billingLegalNameCheck.reason]
      : null;
  const billingTaxIdError =
    taxTerritoryRequired && billingTouched.taxId && !billingTaxIdCheck.ok
      ? SAAS_BILLING_DETAILS_MESSAGES[billingTaxIdCheck.reason]
      : null;
  const [busyActionState, setBusyActionState] = useState<{ organizationId: string; action: string } | null>(null);
  const busyAction = busyActionState?.action ?? null;
  const displayedBusyAction = busyActionState?.organizationId === organizationId ? busyAction : null;
  const [actionErrorState, setActionErrorState] = useState<ActionMessage | null>(null);
  const [noticeState, setNoticeState] = useState<ActionMessage | null>(null);
  const actionError = actionErrorState?.organizationId === organizationId ? actionErrorState.message : "";
  const notice = noticeState?.organizationId === organizationId ? noticeState.message : "";
  const [pendingCheckout, setPendingCheckout] =
    useState<PendingCheckout | null>(null);
  const [pendingPortal, setPendingPortal] = useState<PendingPortal | null>(null);
  const [trialConfirmed, setTrialConfirmed] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const actionInFlight = useRef(false);
  const pendingCommandRef = useRef<PendingCommand | null>(null);
  const uncertainCommandRef = useRef(false);
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(null);
  const [pendingReadState, setPendingReadState] = useState<{ organizationId: string; status: "loading" | "ready" | "blocked"; message?: string }>({ organizationId, status: "loading" });
  const [pendingReadAttempt, setPendingReadAttempt] = useState(0);
  usePendingCommandExitWarning(pendingCommand !== null, pendingCommandRef);

  useEffect(() => {
    if (pendingCommandRef.current && pendingCommandRef.current.organizationId !== organizationId) {
      setPendingReadState({ organizationId, status: "blocked", message: "Hay una operación pendiente en otra academia. Vuelve a ella para resolverla antes de continuar." });
      return;
    }
    setPendingReadState({ organizationId, status: "loading" });
    const stored = readStoredSaasCommand(organizationId);
    if (stored.status === "pending") {
      const command = stored.command;
      const intent: RequestIntent = {
        key: command.key,
        storageKey: saasCommandStorageKey(organizationId),
        body: JSON.parse(command.serializedBody) as Record<string, unknown>,
        serializedBody: command.serializedBody,
        hasPriorAttempt: true,
      };
      const pending = { organizationId, action: command.action, planCode: command.planCode, intent } as PendingCommand;
      pendingCommandRef.current = pending;
      uncertainCommandRef.current = true;
      setPendingCommand(pending);
      setPendingReadState({ organizationId, status: "ready" });
      return;
    }
    if (stored.status === "invalid" || stored.status === "unavailable") {
      setPendingReadState({ organizationId, status: "blocked", message: stored.status === "invalid"
        ? "Hay una operación guardada que no se puede validar. No iniciaremos otra solicitud. Revisa el almacenamiento e inténtalo de nuevo."
        : "No se puede leer el almacenamiento de la operación. No se ha enviado ninguna solicitud." });
      return;
    }
    setPendingReadState({ organizationId, status: "ready" });
  }, [organizationId, pendingReadAttempt]);

  function setBusyAction(action: string | null) {
    setBusyActionState(action === null ? null : { organizationId, action });
  }

  function setActionError(message: string) {
    setActionErrorState({ organizationId, message });
  }

  function setNotice(message: string) {
    setNoticeState({ organizationId, message });
  }

  const loadSnapshot = useCallback(
    async (signal?: AbortSignal) => {
      const requestId = ++requestSequence.current;
      try {
        const params = new URLSearchParams({ organizationId });
        const response = await fetch(
          `${BILLING_ENDPOINT}?${params.toString()}`,
          { cache: "no-store", signal }
        );
        const payload = await response.json().catch(() => null);
        const data = decodeOwnerSaasBillingSnapshot(payload, organizationId);
        if (!response.ok || !data) {
          throw new Error(
            apiErrorMessage(
              payload,
              "No se ha podido cargar el estado del plan. Comprueba la conexión e inténtalo de nuevo."
            )
          );
        }
        if (signal?.aborted || requestSequence.current !== requestId) return;
        setSnapshot(data);
        setLoadState({ organizationId, status: "ready" });
      } catch (error) {
        if (signal?.aborted || requestSequence.current !== requestId) return;
        setLoadState({
          organizationId,
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "No se ha podido cargar el estado del plan. Inténtalo de nuevo.",
        });
      }
    },
    [organizationId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSnapshot(controller.signal);
    return () => controller.abort();
  }, [loadSnapshot, refreshVersion]);

  const currentSnapshot =
    snapshot?.organization.id === organizationId ? snapshot : null;
  const currentLoadState =
    loadState.organizationId === organizationId
      ? loadState
      : ({ organizationId, status: "loading" } as const);
  const stateIsCurrent = currentLoadState.status === "ready";
  const syncIsReady = currentSnapshot
    ? isReadySyncStatus(currentSnapshot.syncStatus)
    : false;
  const syncPresentation = currentSnapshot
    ? syncStatusPresentation(currentSnapshot.syncStatus)
    : null;
  const canStartOperation =
    Boolean(currentSnapshot) &&
    stateIsCurrent &&
    syncIsReady &&
    !busyAction &&
    pendingReadState.organizationId === organizationId && pendingReadState.status === "ready" &&
    !pendingCommand &&
    pendingCheckout?.organizationId !== organizationId;

  function refresh() {
    setActionError("");
    setPendingPortal(null);
    setLoadState({ organizationId, status: "loading" });
    setRefreshVersion((value) => value + 1);
  }

  function getIntent(body: Record<string, unknown>): RequestIntent {
    return { key: crypto.randomUUID(), storageKey: saasCommandStorageKey(organizationId), body, serializedBody: JSON.stringify(body), hasPriorAttempt: false };
  }

  function persistCommand(action: PendingCommand["action"], intent: RequestIntent, planCode?: "starter" | "growth") {
    const command = { organizationId, action, ...(planCode ? { planCode, billingInterval: intent.body.billingInterval as OwnerSaasBillingInterval } : {}), key: intent.key, serializedBody: intent.serializedBody };
    return persistStoredSaasCommand(command);
  }

  async function postAction<T>(endpoint: string, intent: RequestIntent) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": intent.key,
      },
      body: intent.serializedBody,
    });
    const payload = await response.json().catch(() => null);
    const data = responseData<unknown>(payload);
    if (!response.ok || !data) {
      throw new SaasCommandError(
        apiErrorMessage(
          payload,
          "No hemos podido confirmar la operación. Al reintentar se usará la misma solicitud."
        ),
        isDefinitiveSaasCommandRejection(response, payload, { previouslyUncertain: uncertainCommandRef.current })
      );
    }
    return data as T;
  }

  function mayRetry(action: PendingCommand["action"], intent: RequestIntent) {
    const pending = pendingCommandRef.current;
    return pending?.organizationId === organizationId && pending.action === action && pending.intent === intent;
  }

  function rememberCommand(action: PendingCommand["action"], intent: RequestIntent, planCode?: "starter" | "growth") {
    if (pendingCommandRef.current) return;
    const pending = { organizationId, action, intent, planCode };
    uncertainCommandRef.current = intent.hasPriorAttempt;
    pendingCommandRef.current = pending;
    setPendingCommand(pending);
  }

  function clearCommand(intent: RequestIntent) {
    const pending = pendingCommandRef.current;
    if (pending?.intent !== intent) return false;
    const expectedCommand = {
      organizationId,
      action: pending.action,
      ...(pending.planCode ? { planCode: pending.planCode, billingInterval: intent.body.billingInterval as OwnerSaasBillingInterval } : {}),
      key: intent.key,
      serializedBody: intent.serializedBody,
    };
    if (!clearStoredSaasCommand(organizationId, expectedCommand)) return false;
    pendingCommandRef.current = null;
    uncertainCommandRef.current = false;
    setPendingCommand(null);
    return true;
  }

  function commandFailure(error: unknown, intent: RequestIntent | null, preparationMessage: string) {
    if (!intent) { setActionError(preparationMessage); return; }
    if (error instanceof Error && error.message.includes("No se pudo guardar la operación")) {
      setPendingReadState({ organizationId, status: "blocked", message: error.message });
      return;
    }
    if (error instanceof SaasCommandError && error.definitive) {
      if (!clearCommand(intent)) {
        setActionError("No se hizo y queda un intento sin terminar en este navegador. No empieces otro hasta resolverlo.");
        return;
      }
      setActionError(error.message);
      return;
    }
    if (pendingCommandRef.current?.intent === intent) uncertainCommandRef.current = true;
    setActionError("No podemos confirmar el resultado. No inicies otra operación: reintenta únicamente la solicitud pendiente sin cerrar ni recargar esta página.");
  }

  async function startCheckout(planCode: "starter" | "growth", retryIntent?: RequestIntent) {
    if (actionInFlight.current || (retryIntent ? !mayRetry("checkout", retryIntent)
      : (!currentSnapshot || !canStartOperation || pendingCheckout || pendingCommandRef.current))) return;
    actionInFlight.current = true;
    setActionError("");
    setNotice("");
    setPendingPortal(null);
    setBusyAction(`checkout:${planCode}`);
    let intent: RequestIntent | null = null;
    try {
      const body = {
        organizationId,
        planCode,
        billingInterval: interval,
        ...(taxTerritoryRequired && taxTerritory ? { taxTerritory } : {}),
        ...(taxTerritoryRequired && immediateStartConsent ? { immediateStartConsent: true } : {}),
        ...(taxTerritoryRequired && billingLegalNameCheck.ok && billingTaxIdCheck.ok
          ? { billingDetails: { legalName: billingLegalNameCheck.legalName, taxId: billingTaxIdCheck.taxId } }
          : {}),
      };
      intent = retryIntent ?? getIntent(body);
      if (!persistCommand("checkout", intent, planCode)) throw new Error("No se pudo guardar la operación antes de enviarla. No se ha enviado ninguna solicitud.");
      rememberCommand("checkout", intent, planCode);
      const result = await postAction<OwnerSaasCheckoutResult>(
        CHECKOUT_ENDPOINT,
        intent
      );
      if (!isCheckoutResult(result) || !isCheckoutSessionUrl(result.checkoutUrl)) {
        throw new Error(
          "La respuesta de contratación no contiene un enlace válido. No hemos cambiado tu plan; actualiza el estado antes de reintentar."
        );
      }
      if (!clearCommand(intent)) throw new Error("La respuesta se ha validado, pero no hemos podido limpiar el registro local. Reintenta la misma operación.");
      setPendingCheckout({ ...result, organizationId });
      setNotice(
        "El pago está pendiente. Tu plan y sus límites cambiarán cuando se confirme."
      );
      setLoadState({ organizationId, status: "loading" });
      setRefreshVersion((value) => value + 1);
    } catch (error) {
      commandFailure(error, intent, "No se ha podido preparar la contratación. No se ha enviado ninguna solicitud.");
    } finally {
      actionInFlight.current = false;
      setBusyAction(null);
    }
  }

  async function recoverCheckout() {
    if (actionInFlight.current || !stateIsCurrent || currentSnapshot?.syncStatus !== "open"
      || pendingCheckout || pendingCommandRef.current
      || pendingReadState.organizationId !== organizationId || pendingReadState.status !== "ready") return;
    actionInFlight.current = true;
    setBusyAction("recover-checkout");
    setActionError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ organizationId });
      const response = await fetch(`${CHECKOUT_ENDPOINT}?${params.toString()}`, {
        method: "GET", cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      if (activeOrganizationIdRef.current !== organizationId) return;
      const result = responseData<unknown>(payload);
      if (!response.ok || !isCheckoutResult(result) || !isCheckoutSessionUrl(result.checkoutUrl)
        || Date.parse(result.expiresAt) <= Date.now()) {
        throw new Error(apiErrorMessage(payload,
          "No se ha podido recuperar un enlace de pago vigente. Actualiza el estado antes de continuar; no se ha creado otra contratación."));
      }
      setPendingCheckout({ ...result, organizationId });
      setNotice("Hemos recuperado tu pago pendiente. Tu plan no cambia hasta que se confirme.");
    } catch (error) {
      if (activeOrganizationIdRef.current !== organizationId) return;
      setActionError(error instanceof Error ? error.message : "No se ha podido recuperar el enlace de pago. No se ha creado otra contratación.");
    } finally {
      actionInFlight.current = false;
      setBusyAction(null);
    }
  }

  async function openPortal(retryIntent?: RequestIntent) {
    if (actionInFlight.current || (retryIntent ? !mayRetry("portal", retryIntent)
      : (!currentSnapshot || !canStartOperation || !currentSnapshot.actions.canOpenPortal || pendingCommandRef.current))) {
      return;
    }
    actionInFlight.current = true;
    setActionError("");
    setNotice("");
    setPendingCheckout(null);
    setBusyAction("portal");
    let intent: RequestIntent | null = null;
    try {
      const body = { organizationId };
      intent = retryIntent ?? getIntent(body);
      if (!persistCommand("portal", intent)) throw new Error("No se pudo guardar la operación antes de enviarla. No se ha enviado ninguna solicitud.");
      rememberCommand("portal", intent);
      const result = await postAction<OwnerSaasPortalResult>(
        PORTAL_ENDPOINT,
        intent
      );
      if (!isPortalResult(result) || !isPortalSessionUrl(result.portalUrl)) {
        throw new Error(
          "El portal no ha devuelto un enlace seguro. El plan actual no ha cambiado; actualiza el estado."
        );
      }
      if (!clearCommand(intent)) throw new Error("La respuesta se ha validado, pero no hemos podido limpiar el registro local. Reintenta la misma operación.");
      setPendingPortal({ ...result, organizationId });
      setNotice("El portal de facturación está listo. Tu plan no cambia hasta que se confirme cada cambio.");
    } catch (error) {
      commandFailure(error, intent, "No se ha podido preparar el portal. No se ha enviado ninguna solicitud.");
    } finally {
      actionInFlight.current = false;
      setBusyAction(null);
    }
  }

  async function startTrial(retryIntent?: RequestIntent) {
    if (
      actionInFlight.current || (retryIntent ? !mayRetry("trial", retryIntent)
        : (!currentSnapshot || !canStartOperation || !currentSnapshot.actions.canStartTrial || pendingCommandRef.current))
    ) {
      return;
    }
    actionInFlight.current = true;
    setActionError("");
    setNotice("");
    setPendingCheckout(null);
    setBusyAction("trial");
    let intent: RequestIntent | null = null;
    try {
      const body = { organizationId };
      intent = retryIntent ?? getIntent(body);
      if (!persistCommand("trial", intent)) throw new Error("No se pudo guardar la operación antes de enviarla. No se ha enviado ninguna solicitud.");
      rememberCommand("trial", intent);
      const result = await postAction<OwnerSaasTrialResult>(TRIAL_ENDPOINT, intent);
      if (!isTrialResult(result)) {
        throw new Error(
          "No hemos podido validar la respuesta de activación. Actualiza el estado; al reintentar se usará la misma solicitud."
        );
      }
      if (!clearCommand(intent)) throw new Error("La respuesta se ha validado, pero no hemos podido limpiar el registro local. Reintenta la misma operación.");
      setTrialConfirmed(organizationId);
      setNotice(
        `Tu prueba Club dura hasta el ${formatDate(result.endsAt) ?? "final de su periodo"}. No se ha solicitado ningún cobro.`
      );
      if (activeOrganizationIdRef.current === organizationId) {
        setSnapshot(null);
        setLoadState({ organizationId, status: "loading" });
        setRefreshVersion((value) => value + 1);
      }
    } catch (error) {
      commandFailure(error, intent, "No se ha podido preparar la prueba. No se ha enviado ninguna solicitud.");
    } finally {
      actionInFlight.current = false;
      setBusyAction(null);
    }
  }

  function retryPendingCommand() {
    const pending = pendingCommandRef.current;
    if (!pending || pending.organizationId !== organizationId || actionInFlight.current) return;
    if (pending.action === "checkout" && pending.planCode) void startCheckout(pending.planCode, pending.intent);
    else if (pending.action === "portal") void openPortal(pending.intent);
    else if (pending.action === "trial") void startTrial(pending.intent);
  }

  const subscription = currentSnapshot?.subscription ?? null;
  const paymentNotice = subscription && currentSnapshot
    ? saasPaymentNotice(subscription, currentSnapshot.entitlement)
    : null;
  const planCode = currentSnapshot?.entitlement.planCode;
  /** It ended and Stripe has not said so yet, as after a withdrawal. */
  const subscriptionOver = subscription?.cancelAtPeriodEnd === true && planCode === "free";
  // Who pays, still has paid days left or owes a payment cannot buy again: the server refuses it.
  const hasContract =
    subscription !== null &&
    (planCode !== "free" || !["canceled", "incomplete_expired"].includes(subscription.status));
  const trial = currentSnapshot?.trial ?? null;
  const billingDetailsReady =
    !taxTerritoryRequired || (billingLegalNameCheck.ok && billingTaxIdCheck.ok);
  const taxTerritoryReady =
    !taxTerritoryRequired ||
    (taxTerritory !== null &&
      isSpanishTaxTerritoryCheckoutCovered(taxTerritory) &&
      billingDetailsReady &&
      immediateStartConsent);
  const taxTerritoryNotice =
    taxTerritoryRequired && taxTerritory
      ? spanishTaxTerritoryCheckoutNotice(taxTerritory)
      : null;
  const canCheckoutStarter =
    taxTerritoryReady &&
    canStartOperation &&
    !pendingCheckout &&
    trialConfirmed !== organizationId &&
    currentSnapshot?.actions.canCheckoutStarter === true;
  const canCheckoutGrowth =
    taxTerritoryReady &&
    canStartOperation &&
    !pendingCheckout &&
    currentSnapshot?.actions.canCheckoutGrowth === true;
  const activeCheckout = pendingCheckout?.organizationId === organizationId;
  const activePortal = pendingPortal?.organizationId === organizationId;
  const isTrialActive =
    planCode === "starter" &&
    currentSnapshot?.entitlement.source === "trial" &&
    Boolean(trial?.endsAt);
  const activePlanName = planCode ? planLabel(planCode) : "";
  const currentLoadError =
    currentLoadState.status === "error" ? currentLoadState.message : "";

  const loaded = currentSnapshot !== null;
  useEffect(() => {
    // The plan is drawn above it after the page: the link of the read-only notice would land elsewhere.
    if (loaded && window.location.hash === "#regularizar") document.getElementById("regularizar")?.scrollIntoView?.();
  }, [loaded]);

  return (
    <main className={ownerUi.page}>
      <div className="mx-auto max-w-5xl">
        <PageHeader
          title="Plan y facturación"
          description="Lo que tu club paga por Zaltyko. Las cuotas de las familias están en Cobros."
        />
        {currentLoadState.status === "loading" && !currentSnapshot ? (
          <section className="mt-6 bg-white p-6" aria-live="polite">
            <p className="font-semibold">{organizationName}</p>
            <p>Mirando tu plan…</p>
          </section>
        ) : null}

        {currentLoadError ? (
          <section
            className="mt-6 rounded-md border border-z-line border-t-[3px] border-t-signal-ink bg-white p-5"
            role="alert"
          >
            <h2 className="font-display text-xl font-bold">
              No hemos podido actualizar el plan
            </h2>
            {currentSnapshot ? null : <p className="mt-2 font-semibold">{organizationName}</p>}
            <p className="mt-2 text-sm leading-6 text-z-soft">
              {currentLoadError}
              {currentSnapshot
                ? " Lo que ves puede estar desactualizado. No podrás cambiar nada hasta que se actualice."
                : ""}
            </p>
            <button
              type="button"
              className="touch-target mt-4 rounded-full bg-z-ink px-5 text-sm font-bold text-white disabled:opacity-60"
              onClick={refresh}
              disabled={busyAction !== null}
            >
              Volver a consultar
            </button>
          </section>
        ) : null}

        {currentSnapshot ? (
          <>
            <section
              className="rounded-[12px] mt-6 grid gap-4 border border-z-line bg-white p-5 sm:grid-cols-2 sm:p-6"
              aria-label="Estado actual del plan"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-z-soft">
                  {/* Del servidor, no de la dirección de la página. */}
                  {currentSnapshot.organization.name ?? organizationName}
                </p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {activePlanName}
                </p>
                <p className="mt-1 text-sm text-z-soft">
                  {sourceLabel(currentSnapshot.entitlement.source)}
                  {currentSnapshot.entitlement.effectiveUntil
                    ? ` · hasta ${formatDate(currentSnapshot.entitlement.effectiveUntil) ?? "fecha por confirmar"}`
                    : ""}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-bold uppercase tracking-wide text-z-soft">
                  Límite de gimnastas
                </p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {currentSnapshot.limits.maxAthletes === null
                    ? "Sin límite"
                    : `${currentSnapshot.limits.maxAthletes} gimnastas`}
                </p>
              </div>
              {subscription ? (
                <div className="border-t border-z-line pt-4 sm:col-span-2 sm:flex sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <p className="text-sm font-bold">
                      Suscripción {subscriptionStatusLabel(subscriptionOver ? "canceled" : subscription.status)}
                    </p>
                    <p className="mt-1 text-sm text-z-soft">
                      {subscription.billingInterval === "year"
                        ? "Facturación anual"
                        : subscription.billingInterval === "month"
                          ? "Facturación mensual"
                          : "Periodo de facturación por confirmar"}
                      {subscription.currentPeriodEndsAt
                        ? ` · periodo hasta ${formatDate(subscription.currentPeriodEndsAt) ?? "fecha por confirmar"}`
                        : ""}
                    </p>
                    {subscription.cancelAtPeriodEnd && !subscriptionOver ? (
                      <p className="mt-2 text-sm font-semibold text-ochre-ink">
                        No se renovará. El plan termina al final del periodo y tienes acceso hasta entonces.
                      </p>
                    ) : null}
                    {paymentNotice ? (
                      <p className="mt-2 max-w-2xl text-sm text-ochre-ink" role="status">
                        {paymentNotice}
                      </p>
                    ) : null}
                    {currentSnapshot.actions.canOpenPortal && subscription.status !== "canceled" && !subscriptionOver ? (
                      <p className="mt-2 text-sm text-z-soft">
                        {subscription.cancelAtPeriodEnd
                          ? "¿Has cambiado de idea? Puedes reactivarla antes de esa fecha."
                          : "Cambia la tarjeta o date de baja cuando quieras. Tus facturas te llegan por correo."}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="touch-target mt-4 w-full rounded-full border border-z-line px-5 text-sm font-bold text-z-ink hover:bg-z-canvas disabled:cursor-not-allowed disabled:opacity-50 sm:mt-0 sm:w-auto"
                    onClick={() => void openPortal()}
                    disabled={
                      !canStartOperation ||
                      currentLoadState.status !== "ready" ||
                      !currentSnapshot.actions.canOpenPortal ||
                      activePortal
                    }
                  >
                    {displayedBusyAction === "portal"
                      ? "Preparando portal…"
                      : "Gestionar suscripción"}
                  </button>
                </div>
              ) : null}
              {currentSnapshot.entitlement.source === "contract" && currentSnapshot.entitlement.effectiveUntil ? (
                <p className="border-t border-z-line pt-4 text-sm text-z-soft sm:col-span-2">
                  Club es gratis hasta ese día. Después vuelves a Gratis y no se cobra nada. Si contratas antes, empiezas a
                  pagar en ese momento y pierdes los días gratis que queden.
                </p>
              ) : null}
              {isTrialActive ? (
                <div className="border-t border-z-line pt-4 sm:col-span-2">
                  <p className="text-sm font-bold">Prueba Club activa</p>
                  <p className="mt-1 text-sm text-z-soft">
                    {trial?.endsAt
                      ? `Finaliza el ${formatDate(trial.endsAt) ?? "fecha por confirmar"}. No se hará ningún cobro automático al terminar.`
                      : "Todavía no tenemos la fecha de fin."}
                  </p>
                </div>
              ) : null}
            </section>

            {subscription ? (
              <OwnerContractWithdrawal key={organizationId} organizationId={organizationId} onWithdrawn={refresh} />
            ) : null}

            {!syncIsReady ? (
              <section
                className="mt-4 rounded-md border border-z-line border-t-[3px] border-t-ochre bg-white p-5"
                role="status"
              >
                <p className="font-semibold">
                  {syncPresentation?.title ?? "Estado de facturación en revisión"}
                </p>
                <p className="mt-1 text-sm leading-6 text-z-soft">
                  {syncPresentation?.message ??
                    "Sigues con tu plan actual. El plan nuevo se activa cuando se confirme."}
                </p>
                <button
                  type="button"
                  className="touch-target mt-3 rounded-full border border-z-line px-5 text-sm font-bold disabled:opacity-60"
                  onClick={refresh}
                  disabled={busyAction !== null}
                >
                  Actualizar estado
                </button>
                {currentSnapshot.syncStatus === "open" && !pendingCheckout && !pendingCommand
                  && pendingReadState.organizationId === organizationId && pendingReadState.status === "ready" ? (
                    <button
                      type="button"
                      className="touch-target ml-3 mt-3 rounded-full border border-z-ink px-5 text-sm font-bold disabled:opacity-60"
                      onClick={() => void recoverCheckout()}
                      disabled={busyAction !== null || !stateIsCurrent}
                    >
                      {displayedBusyAction === "recover-checkout" ? "Recuperando enlace…" : "Recuperar pago pendiente"}
                    </button>
                  ) : null}
              </section>
            ) : null}
          </>
        ) : null}

        {notice ? (
          <div
            className="mt-4 rounded-md border border-z-line border-t-[3px] border-t-z-ink bg-white p-4 text-sm leading-6 text-z-ink"
            role="status"
            aria-live="polite"
          >
            {notice}
          </div>
        ) : null}
        {pendingCommand ? (
          <section className="rounded-[12px] mt-4 border border-ochre-line bg-ochre-wash p-5" aria-label="Cambio de plan pendiente" aria-busy={busyAction !== null}>
            {pendingCommand.organizationId === organizationId ? <>
              <p className="font-semibold">{pendingCommand.action === "checkout" ? `Contratación de Club · ${pendingCommand.intent.body.billingInterval === "year" ? "pago anual" : "mensual"}` : pendingCommand.action === "portal" ? "Preparación del Portal" : "Activación de la prueba"}: pendiente de confirmar.</p>
              <p className="mt-2 text-sm">No cierres esta página y vuelve a intentarlo: seguimos con lo mismo, sin contratar ni cobrar dos veces.</p>
              <button type="button" className="touch-target mt-3 rounded-full border px-5 text-sm font-bold disabled:opacity-50" disabled={busyAction !== null} onClick={retryPendingCommand}>Reintentar la operación pendiente</button>
            </> : <p>Hay un cambio de plan pendiente en otra academia. Vuelve a ella para terminarlo antes de empezar otro.</p>}
          </section>
        ) : null}
        {actionError ? (
          <div className="mt-4 rounded-md border border-z-line border-t-[3px] border-t-rose-700 bg-white p-4" role="alert">
            <p className="text-sm leading-6 text-z-ink">{actionError}</p>
          </div>
        ) : null}
        {pendingReadState.organizationId === organizationId && pendingReadState.status === "blocked" ? (
          <div className="mt-4 rounded-md border border-z-line border-t-[3px] border-t-signal-ink bg-white p-4" role="alert">
            <p className="text-sm leading-6 text-z-ink">{pendingReadState.message}</p>
            <button type="button" className="touch-target mt-2 rounded-full border px-4 text-sm font-bold" onClick={() => setPendingReadAttempt((value) => value + 1)}>Volver a comprobar la operación guardada</button>
          </div>
        ) : null}

        {activeCheckout ? (
          <section className="rounded-[12px] mt-4 border border-z-ink bg-white p-5">
            <h2 className="font-display text-xl font-bold">
              Pago pendiente de confirmación
            </h2>
            <p className="mt-2 text-sm leading-6 text-z-soft">
              El pago está preparado. Tu plan actual sigue igual hasta que se confirme.
            </p>
            <a
              className="touch-target mt-4 inline-flex rounded-full bg-z-ink px-5 text-sm font-bold text-white hover:bg-black"
              href={pendingCheckout.checkoutUrl}
              target="_blank"
              rel="noreferrer"
            >
              Continuar al pago seguro
            </a>
            <p className="mt-3 text-xs leading-5 text-z-soft">
              Si vuelves aquí, actualiza antes de empezar otro pago.
            </p>
          </section>
        ) : null}

        {activePortal ? (
          <section className="rounded-[12px] mt-4 border border-z-line bg-white p-5">
            <h2 className="font-display text-xl font-bold">
              Portal de facturación listo
            </h2>
            <p className="mt-2 text-sm leading-6 text-z-soft">
              Los cambios se verán cuando se confirmen.
            </p>
            <a
              className="touch-target mt-4 inline-flex rounded-full border border-z-line px-5 text-sm font-bold text-z-ink hover:bg-z-canvas"
              href={pendingPortal.portalUrl}
              target="_blank"
              rel="noreferrer"
            >
              Abrir portal seguro
            </a>
          </section>
        ) : null}

        {/* Aunque el plan no se pueda leer: lo que sobra se archiva igual. */}
        <OwnerPlanUsage organizationId={organizationId} />

        {currentSnapshot && !hasContract ? (
          <section className="mt-8" aria-labelledby="available-plans-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="available-plans-title"
                  className="font-display text-2xl font-bold"
                >
                  {currentSnapshot.limits.maxAthletes === null ? "Seguir con Club" : "Pasar a Club"}
                </h2>
              </div>
              {marketNotice ? null : <fieldset className="flex items-center gap-1 rounded-full border border-z-line bg-white p-1" disabled={pendingCommand !== null || busyAction !== null}>
                <legend className="sr-only">Periodo de facturación</legend>
                {(["month", "year"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={interval === value}
                    className={`touch-target rounded-full px-4 text-sm font-semibold ${interval === value ? "bg-z-ink text-white" : "text-z-soft hover:bg-z-canvas"}`}
                    onClick={() => { if (!pendingCommandRef.current && !actionInFlight.current) setInterval(value); }}
                  >
                    {value === "month" ? "Mensual" : "Anual"}
                  </button>
                ))}
              </fieldset>}
            </div>

            {marketNotice ? (
              <p
                role="note"
                className="mt-5 rounded-md border border-z-line border-t-[3px] border-t-ochre bg-white p-4 text-sm leading-6 text-z-soft"
              >
                {marketNotice}
              </p>
            ) : null}

            {trial?.eligible && currentSnapshot.actions.canStartTrial ? (
              <div className="mt-5 flex flex-col gap-4 rounded-md border border-z-line border-t-[3px] border-t-z-ink bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    {trial.months ? `Tienes Club gratis ${trial.months} meses` : "Prueba Club durante 30 días"}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-z-soft">
                    {trial.months
                      ? "Por ser de los primeros clubes de la lista. Sin tarjeta y sin cobro al terminar. Empiezan a contar cuando pulses."
                      : "Sin tarjeta y sin cobro automático al terminar. La prueba solo se activa cuando tú la solicitas."}
                  </p>
                </div>
                <button
                  type="button"
                  className="touch-target w-full shrink-0 rounded-full bg-z-ink px-5 text-sm font-bold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  onClick={() => void startTrial()}
                  disabled={
                    !canStartOperation ||
                    !currentSnapshot.actions.canStartTrial ||
                    trialConfirmed === organizationId
                  }
                >
                  {displayedBusyAction === "trial" ? "Un momento…" : trial.months ? `Empezar mis ${trial.months} meses` : "Activar prueba"}
                </button>
                {trial.nextEligibleAt && !trial.months ? (
                  <p className="text-xs text-z-soft">
                    Disponible de nuevo desde {formatDate(trial.nextEligibleAt) ?? "fecha por confirmar"}.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-5 grid gap-4">
              {(["starter"] as const).map((code) => {
                const product = PRODUCT_PLAN_BY_CODE.club;
                const available =
                  code === "starter" ? canCheckoutStarter : canCheckoutGrowth;
                const busy = displayedBusyAction === `checkout:${code}`;
                const checkoutButtonLabel = (() => {
                  if (busy) return "Preparando sesión…";
                  if (!stateIsCurrent) return "Actualizando estado…";
                  if (!syncIsReady) {
                    return syncPresentation?.actionLabel ?? "Revisión necesaria";
                  }
                  if (taxTerritoryRequired && !taxTerritory) {
                    return "Indica la sede fiscal";
                  }
                  if (
                    taxTerritoryRequired &&
                    isSpanishTaxTerritoryCheckoutCovered(taxTerritory!) &&
                    !billingDetailsReady
                  ) {
                    return "Completa los datos de factura";
                  }
                  if (
                    taxTerritoryRequired &&
                    isSpanishTaxTerritoryCheckoutCovered(taxTerritory!) &&
                    !immediateStartConsent
                  ) {
                    return "Marca la casilla para contratar";
                  }
                  return available
                    ? `Contratar ${planLabel(code)}`
                    : "No disponible ahora";
                })();
                return (
                  <article
                    key={code}
                    className="flex flex-col rounded-[12px] border border-z-line bg-white p-5 sm:p-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-2xl font-bold">
                          {planLabel(code)}
                        </h3>
                        <p className="mt-1 text-sm text-z-soft">
                          Gimnastas, equipo, grupos y clases sin límite
                        </p>
                      </div>
                    </div>
                    {marketNotice ? null : formatPriceWithVat(code, interval) ? (
                      <>
                        {/* Precio final para consumidores (art. 20 TRLGDCU): IVA incluido. */}
                        <p className="mt-5 font-display text-3xl font-bold">
                          {formatPriceWithVat(code, interval)}
                          <span className="ml-2 text-sm font-semibold text-z-soft">
                            {priceSubtitle(code, interval)}, IVA incluido
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-z-soft">
                        Base {formatPrice(code, interval)} antes del IVA. Península y Baleares.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-5 font-display text-3xl font-bold">
                          {formatPrice(code, interval) ?? "Consultar"}
                          <span className="ml-2 text-sm font-semibold text-z-soft">
                            {priceSubtitle(code, interval)}
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-z-soft">Precio antes del IVA.</p>
                      </>
                    )}
                    {interval === "year" && !marketNotice ? (
                      <p className="mt-1 text-sm text-z-soft">
                        Pago anual por adelantado.
                      </p>
                    ) : null}
                    <details className="mt-3">
                    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Todo lo que incluye</summary>
                    <ul className="space-y-2 text-sm text-z-soft">
                      {product.features.filter((feature) => !feature.startsWith("Cobro automático")).map((feature) => (
                        <li key={feature} className="flex gap-2">
                          <span aria-hidden="true" className="font-bold text-z-brand-600">
                            ✓
                          </span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    </details>
                    {/* Con la facturación parada no se pide rellenar nada. */}
                    {marketNotice ? null : taxTerritoryRequired && syncIsReady ? (
                      <details className="mt-1 border-t border-z-line">
                        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Rellenar los datos y contratar</summary>
            {taxTerritoryRequired && !marketNotice ? (
              <fieldset
                className="mt-5 rounded-md border border-z-line bg-white p-4 sm:p-5"
                disabled={pendingCommand !== null || busyAction !== null}
              >
                <legend className="px-1 text-sm font-bold">
                  Sede fiscal de la academia
                </legend>
                <p className="text-sm leading-6 text-z-soft">
                  La usamos para aplicar el IVA en la contratación. Debe coincidir
                  con la dirección de facturación que indiques en el pago.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SPANISH_TAX_TERRITORIES.map((value) => (
                    <label
                      key={value}
                      className={`touch-target inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-z-ink ${taxTerritory === value ? "border-z-ink bg-z-ink text-white" : "border-z-line text-z-soft hover:bg-z-canvas"}`}
                    >
                      <input
                        type="radio"
                        name={`tax-territory-${organizationId}`}
                        value={value}
                        checked={taxTerritory === value}
                        onChange={() => { if (!pendingCommandRef.current && !actionInFlight.current) setTaxTerritory(value); }}
                        className="sr-only"
                      />
                      {SPANISH_TAX_TERRITORY_LABELS[value]}
                    </label>
                  ))}
                </div>
                {taxTerritoryNotice ? (
                  <p
                    role="note"
                    className="mt-4 rounded-md border border-z-line border-t-[3px] border-t-ochre bg-white p-4 text-sm leading-6 text-z-soft"
                  >
                    {taxTerritoryNotice}
                  </p>
                ) : null}
                <div className="mt-4 border-t border-z-line pt-4">
                  <p className="text-sm font-bold">Datos de la factura</p>
                  <p className="mt-1 text-sm leading-6 text-z-soft">
                    Emitimos factura completa con estos datos. Comprobamos que el
                    NIF, NIE o CIF sea válido antes de pasar al pago.
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`billing-legal-name-${organizationId}`} className={ownerUi.label}>
                        Razón social o nombre del titular
                      </label>
                      <input
                        id={`billing-legal-name-${organizationId}`}
                        type="text"
                        autoComplete="organization"
                        required
                        maxLength={SAAS_BILLING_LEGAL_NAME_MAX_LENGTH}
                        className={`mt-1 ${ownerUi.field}`}
                        value={billingLegalName}
                        aria-invalid={billingLegalNameError ? true : undefined}
                        aria-describedby={billingLegalNameError ? `billing-legal-name-error-${organizationId}` : undefined}
                        onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setBillingLegalName(event.target.value); }}
                        onBlur={() => setBillingTouched((touched) => ({ ...touched, legalName: true }))}
                      />
                      {billingLegalNameError ? (
                        <p id={`billing-legal-name-error-${organizationId}`} role="alert" className="mt-1 text-sm leading-6 text-rose-700">
                          {billingLegalNameError}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor={`billing-tax-id-${organizationId}`} className={ownerUi.label}>
                        NIF, NIE o CIF
                      </label>
                      <input
                        id={`billing-tax-id-${organizationId}`}
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        required
                        maxLength={20}
                        className={`mt-1 ${ownerUi.field}`}
                        value={billingTaxId}
                        aria-invalid={billingTaxIdError ? true : undefined}
                        aria-describedby={billingTaxIdError ? `billing-tax-id-error-${organizationId}` : undefined}
                        onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setBillingTaxId(event.target.value); }}
                        onBlur={() => setBillingTouched((touched) => ({ ...touched, taxId: true }))}
                      />
                      {billingTaxIdError ? (
                        <p id={`billing-tax-id-error-${organizationId}`} role="alert" className="mt-1 text-sm leading-6 text-rose-700">
                          {billingTaxIdError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
                <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-z-line pt-4 text-sm leading-6">
                  <input
                    type="checkbox"
                    required
                    className="mt-1 h-4 w-4 shrink-0 accent-z-ink"
                    checked={immediateStartConsent}
                    onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setImmediateStartConsent(event.target.checked); }}
                  />
                  <span>{IMMEDIATE_START_CONSENT_TEXT}</span>
                </label>
                <p className="mt-3 text-sm leading-6 text-z-soft">
                  Al contratar aceptas los{" "}
                  <a href="/terminos" target="_blank" rel="noreferrer" className="font-semibold underline">términos y condiciones</a>
                  {" "}y el{" "}
                  <a href="/contrato-datos" target="_blank" rel="noreferrer" className="font-semibold underline">contrato de datos</a>.
                </p>
              </fieldset>
            ) : null}
                    <button
                      type="button"
                      className="touch-target mt-6 w-full rounded-full bg-z-ink px-5 text-sm font-bold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void startCheckout(code)}
                      disabled={!available || !stateIsCurrent || busyAction !== null}
                    >
                      {checkoutButtonLabel}
                    </button>
                      </details>
                    ) : (
                    <button
                      type="button"
                      className="touch-target mt-6 w-full rounded-full bg-z-ink px-5 text-sm font-bold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void startCheckout(code)}
                      disabled={!available || !stateIsCurrent || busyAction !== null}
                    >
                      {checkoutButtonLabel}
                    </button>
                    )}
                  </article>
                );
              })}
            </div>

            {trial?.eligible === false && trial.nextEligibleAt ? (
              <p className="mt-4 text-sm text-z-soft">
                La prueba podrá volver a solicitarse desde {formatDate(trial.nextEligibleAt) ?? "la fecha indicada"}.
              </p>
            ) : null}
          </section>
        ) : null}

        {currentSnapshot ? (
          <aside className="rounded-[12px] mt-5 border border-z-line bg-z-canvas p-5">
            <h3 className="font-display text-lg font-bold">¿Tienes más de una sede?</h3>
            <p className="mt-1 text-sm leading-6 text-z-soft">La primera sede está incluida. Cada sede adicional cuesta 20 €/mes o 200 €/año, IVA incluido; el importe se ajusta al número de sedes activas.</p>
          </aside>
        ) : null}

        {currentSnapshot && syncIsReady && currentLoadState.status === "ready" ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-z-line pt-4">
            <p className="text-xs text-z-soft">
              Datos al día. Aquí no se ven datos de tarjeta.
            </p>
            <button
              type="button"
              className="touch-target rounded-full px-4 text-sm font-bold text-z-brand-700 underline underline-offset-4 disabled:opacity-50"
              onClick={refresh}
              disabled={busyAction !== null}
            >
              Actualizar estado
            </button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
