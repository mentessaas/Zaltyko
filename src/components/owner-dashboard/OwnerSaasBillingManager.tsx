"use client";

import { ClubButton, Segmented } from "@/components/club/controls";
import { StageHeader } from "@/components/club/EmptyStage";
import { fieldClass } from "@/components/club/schedule/fields";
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

const CARD = "grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[26px] border border-club-line p-5 sm:p-7";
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

  const until = currentSnapshot?.entitlement.effectiveUntil;
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <StageHeader of="club" title={activePlanName ? `Tienes el plan ${activePlanName}` : "Tu plan"}>
          {currentSnapshot ? (
            <div aria-label="Estado actual del plan" role="group" className="mt-2 grid gap-0.5 text-lg leading-snug">
              {/* From the server, not from the address of the page. */}
              <p className="font-semibold">{currentSnapshot.organization.name ?? organizationName}</p>
              <p>
                {sourceLabel(currentSnapshot.entitlement.source)}
                {until ? `, hasta el ${formatDate(until) ?? "día que se confirme"}` : ""}
              </p>
              <p>
                Gimnastas: <span>{currentSnapshot.limits.maxAthletes === null ? "Sin límite" : `hasta ${currentSnapshot.limits.maxAthletes}`}</span>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-lg">Lo que tu club paga por Zaltyko.</p>
          )}
        </StageHeader>
        {currentLoadState.status === "loading" && !currentSnapshot ? (
          <p aria-live="polite" className="text-club-soft">
            Mirando el plan de {organizationName}…
          </p>
        ) : null}

        {currentLoadError ? (
          <section
            className={CARD}
            role="alert"
          >
            <h2 className="text-2xl font-bold">
              No hemos podido actualizar el plan
            </h2>
            {currentSnapshot ? null : <p className="mt-2 font-semibold">{organizationName}</p>}
            <p className="mt-2 text-club-soft">
              {currentLoadError}
              {currentSnapshot
                ? " Lo que ves puede estar desactualizado. No podrás cambiar nada hasta que se actualice."
                : ""}
            </p>
            <ClubButton
              className="mt-4"
              onClick={refresh}
              disabled={busyAction !== null}
            >
              Volver a consultar
            </ClubButton>
          </section>
        ) : null}

        {currentSnapshot ? (
          <>
            {subscription || isTrialActive || (currentSnapshot.entitlement.source === "contract" && until) ? (
              <section aria-label="Lo que pagas" className={CARD}>
              {subscription ? (
                <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
                  <div>
                    <p className="text-xl font-bold">
                      Suscripción {subscriptionStatusLabel(subscriptionOver ? "canceled" : subscription.status)}
                    </p>
                    <p className="mt-1 text-club-soft">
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
                      <p className="mt-2 font-semibold">
                        No se renovará. El plan termina al final del periodo y tienes acceso hasta entonces.
                      </p>
                    ) : null}
                    {paymentNotice ? (
                      <p className="mt-2 max-w-[56ch] font-semibold" role="status">
                        {paymentNotice}
                      </p>
                    ) : null}
                    {currentSnapshot.actions.canOpenPortal && subscription.status !== "canceled" && !subscriptionOver ? (
                      <p className="mt-2 text-club-soft">
                        {subscription.cancelAtPeriodEnd
                          ? "¿Has cambiado de idea? Puedes reactivarla antes de esa fecha."
                          : "Cambia la tarjeta o date de baja cuando quieras. Tus facturas te llegan por correo."}
                      </p>
                    ) : null}
                  </div>
                  <ClubButton
                    tone="soft"
                    className="mt-3"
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
                  </ClubButton>
                </div>
              ) : null}
              {currentSnapshot.entitlement.source === "contract" && currentSnapshot.entitlement.effectiveUntil ? (
                <p className="max-w-[60ch]">
                  Club es gratis hasta ese día. Después vuelves a Gratis y no se cobra nada. Si contratas antes, empiezas a
                  pagar en ese momento y pierdes los días gratis que queden.
                </p>
              ) : null}
              {isTrialActive ? (
                <div>
                  <p className="text-xl font-bold">Prueba Club activa</p>
                  <p className="mt-1 text-club-soft">
                    {trial?.endsAt
                      ? `Finaliza el ${formatDate(trial.endsAt) ?? "fecha por confirmar"}. No se hará ningún cobro automático al terminar.`
                      : "Todavía no tenemos la fecha de fin."}
                  </p>
                </div>
              ) : null}
              </section>
            ) : null}

            {subscription ? (
              <OwnerContractWithdrawal key={organizationId} organizationId={organizationId} onWithdrawn={refresh} />
            ) : null}

            {!syncIsReady ? (
              <section
                className={CARD}
                role="status"
              >
                <p className="font-semibold">
                  {syncPresentation?.title ?? "Estado de facturación en revisión"}
                </p>
                <p className="mt-1 text-club-soft">
                  {syncPresentation?.message ??
                    "Sigues con tu plan actual. El plan nuevo se activa cuando se confirme."}
                </p>
                <ClubButton
                  tone="soft"
                  className="mt-3 justify-self-start"
                  onClick={refresh}
                  disabled={busyAction !== null}
                >
                  Actualizar estado
                </ClubButton>
                {currentSnapshot.syncStatus === "open" && !pendingCheckout && !pendingCommand
                  && pendingReadState.organizationId === organizationId && pendingReadState.status === "ready" ? (
                    <ClubButton
                      tone="soft"
                      className="mt-3"
                      onClick={() => void recoverCheckout()}
                      disabled={busyAction !== null || !stateIsCurrent}
                    >
                      {displayedBusyAction === "recover-checkout" ? "Recuperando enlace…" : "Recuperar pago pendiente"}
                    </ClubButton>
                  ) : null}
              </section>
            ) : null}
          </>
        ) : null}

        {notice ? (
          <div
            className="rounded-2xl bg-club-fill px-4 py-3 font-semibold"
            role="status"
            aria-live="polite"
          >
            {notice}
          </div>
        ) : null}
        {pendingCommand ? (
          <section className="grid justify-items-start gap-2 rounded-[26px] bg-club-fill p-5 sm:p-6" aria-label="Cambio de plan pendiente" aria-busy={busyAction !== null}>
            {pendingCommand.organizationId === organizationId ? <>
              <p className="font-semibold">{pendingCommand.action === "checkout" ? `Contratación de Club · ${pendingCommand.intent.body.billingInterval === "year" ? "pago anual" : "mensual"}` : pendingCommand.action === "portal" ? "Preparación del Portal" : "Activación de la prueba"}: pendiente de confirmar.</p>
              <p className="mt-1">No cierres esta página y vuelve a intentarlo: seguimos con lo mismo, sin contratar ni cobrar dos veces.</p>
              <ClubButton tone="soft" disabled={busyAction !== null} onClick={retryPendingCommand}>Reintentar la operación pendiente</ClubButton>
            </> : <p>Hay un cambio de plan pendiente en otra academia. Vuelve a ella para terminarlo antes de empezar otro.</p>}
          </section>
        ) : null}
        {actionError ? (
          <div className="font-semibold text-club-due" role="alert">
            <p className="">{actionError}</p>
          </div>
        ) : null}
        {pendingReadState.organizationId === organizationId && pendingReadState.status === "blocked" ? (
          <div className="grid justify-items-start gap-2" role="alert">
            <p className="">{pendingReadState.message}</p>
            <ClubButton tone="soft" onClick={() => setPendingReadAttempt((value) => value + 1)}>Volver a comprobar la operación guardada</ClubButton>
          </div>
        ) : null}

        {activeCheckout ? (
          <section className={CARD}>
            <h2 className="text-2xl font-bold">
              Pago pendiente de confirmación
            </h2>
            <p className="mt-2 text-club-soft">
              El pago está preparado. Tu plan actual sigue igual hasta que se confirme.
            </p>
            <ClubButton asChild className="mt-4"><a href={pendingCheckout.checkoutUrl} target="_blank" rel="noreferrer">Continuar al pago seguro</a></ClubButton>
            <p className="mt-3 text-club-soft">
              Si vuelves aquí, actualiza antes de empezar otro pago.
            </p>
          </section>
        ) : null}

        {activePortal ? (
          <section className={CARD}>
            <h2 className="text-2xl font-bold">
              Portal de facturación listo
            </h2>
            <p className="mt-2 text-club-soft">
              Los cambios se verán cuando se confirmen.
            </p>
            <ClubButton asChild className="mt-4"><a href={pendingPortal.portalUrl} target="_blank" rel="noreferrer">Abrir portal seguro</a></ClubButton>
          </section>
        ) : null}

        {/* Aunque el plan no se pueda leer: lo que sobra se archiva igual. */}
        <OwnerPlanUsage organizationId={organizationId} />

        {currentSnapshot && !hasContract ? (
          <section className="mt-3" aria-labelledby="available-plans-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="available-plans-title"
                  className="text-2xl font-bold"
                >
                  {currentSnapshot.limits.maxAthletes === null ? "Seguir con Club" : "Pasar a Club"}
                </h2>
              </div>
              {marketNotice ? null : (
                <Segmented<OwnerSaasBillingInterval>
                  label="Periodo de facturación"
                  options={[
                    { value: "month", label: "Mensual" },
                    { value: "year", label: "Anual" },
                  ]}
                  value={interval}
                  disabled={pendingCommand !== null || busyAction !== null}
                  onChange={(value) => {
                    if (!pendingCommandRef.current && !actionInFlight.current) setInterval(value);
                  }}
                />
              )}
            </div>

            {marketNotice ? (
              <p
                role="note"
                className="mt-3 max-w-[64ch]"
              >
                {marketNotice}
              </p>
            ) : null}

            {trial?.eligible && currentSnapshot.actions.canStartTrial ? (
              <div className="mt-4 flex flex-col gap-4 rounded-[26px] bg-club-fill p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h3 className="text-2xl font-bold">
                    {trial.months ? `Tienes Club gratis ${trial.months} meses` : "Prueba Club durante 30 días"}
                  </h3>
                  <p className="mt-1 text-club-soft">
                    {trial.months
                      ? "Por ser de los 50 primeros clubes. Sin tarjeta y sin cobro al terminar. Empiezan a contar cuando pulses."
                      : "Sin tarjeta y sin cobro automático al terminar. La prueba solo se activa cuando tú la solicitas."}
                  </p>
                </div>
                <ClubButton
                  className="w-full sm:w-auto"
                  onClick={() => void startTrial()}
                  disabled={
                    !canStartOperation ||
                    !currentSnapshot.actions.canStartTrial ||
                    trialConfirmed === organizationId
                  }
                >
                  {displayedBusyAction === "trial" ? "Un momento…" : trial.months ? `Empezar mis ${trial.months} meses` : "Activar prueba"}
                </ClubButton>
                {trial.nextEligibleAt && !trial.months ? (
                  <p className="text-club-soft">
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
                    className="flex flex-col rounded-[26px] border border-club-line p-5 sm:p-7"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-2xl font-bold">
                          {planLabel(code)}
                        </h3>
                        <p className="mt-1 text-club-soft">
                          Gimnastas, equipo, grupos y clases sin límite
                        </p>
                      </div>
                    </div>
                    {marketNotice ? null : formatPriceWithVat(code, interval) ? (
                      <>
                        {/* Precio final para consumidores (art. 20 TRLGDCU): IVA incluido. */}
                        <p className="mt-5 font-club-display text-[40px] font-bold leading-none">
                          {formatPriceWithVat(code, interval)}
                          <span className="mt-2 block text-base font-semibold leading-snug text-club-soft">
                            {priceSubtitle(code, interval)}, IVA incluido
                          </span>
                        </p>
                        <p className="mt-1 text-club-soft">
                        Base {formatPrice(code, interval)} antes del IVA. Península y Baleares.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-5 font-club-display text-[40px] font-bold leading-none">
                          {formatPrice(code, interval) ?? "Consultar"}
                          <span className="ml-2 text-base font-semibold text-club-soft">
                            {priceSubtitle(code, interval)}
                          </span>
                        </p>
                        <p className="mt-1 text-club-soft">Precio antes del IVA.</p>
                      </>
                    )}
                    {interval === "year" && !marketNotice ? (
                      <p className="mt-1 text-club-soft">
                        Pago anual por adelantado.
                      </p>
                    ) : null}
                    <details className="mt-3">
                    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Todo lo que incluye</summary>
                    <ul className="space-y-2 text-club-soft">
                      {product.features.filter((feature) => !feature.startsWith("Cobro automático")).map((feature) => (
                        <li key={feature} className="flex gap-2">
                          <span aria-hidden="true" className="font-bold text-club-go">
                            ✓
                          </span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    </details>
                    {/* Con la facturación parada no se pide rellenar nada. */}
                    {marketNotice ? null : taxTerritoryRequired && syncIsReady ? (
                      <details className="mt-1 border-t border-club-line">
                        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Rellenar los datos y contratar</summary>
            {taxTerritoryRequired && !marketNotice ? (
              <fieldset
                className="mt-2 min-w-0"
                disabled={pendingCommand !== null || busyAction !== null}
              >
                <legend className="text-xl font-bold">
                  Sede fiscal de la academia
                </legend>
                <p className="text-club-soft">
                  La usamos para aplicar el IVA en la contratación. Debe coincidir
                  con la dirección de facturación que indiques en el pago.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SPANISH_TAX_TERRITORIES.map((value) => (
                    <label
                      key={value}
                      className={`inline-flex min-h-12 cursor-pointer items-center rounded-[14px] px-4 font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-club-go ${taxTerritory === value ? "bg-club-ink text-club-bg" : "bg-club-fill hover:bg-club-fill-2"}`}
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
                    className="mt-4 rounded-2xl bg-club-fill p-4 font-semibold"
                  >
                    {taxTerritoryNotice}
                  </p>
                ) : null}
                <div className="mt-5">
                  <p className="text-xl font-bold">Datos de la factura</p>
                  <p className="mt-1 text-club-soft">
                    Emitimos factura completa con estos datos. Comprobamos que el
                    NIF, NIE o CIF sea válido antes de pasar al pago.
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`billing-legal-name-${organizationId}`} className="font-semibold">
                        Razón social o nombre del titular
                      </label>
                      <input
                        id={`billing-legal-name-${organizationId}`}
                        type="text"
                        autoComplete="organization"
                        required
                        maxLength={SAAS_BILLING_LEGAL_NAME_MAX_LENGTH}
                        className={`mt-1.5 ${fieldClass}`}
                        value={billingLegalName}
                        aria-invalid={billingLegalNameError ? true : undefined}
                        aria-describedby={billingLegalNameError ? `billing-legal-name-error-${organizationId}` : undefined}
                        onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setBillingLegalName(event.target.value); }}
                        onBlur={() => setBillingTouched((touched) => ({ ...touched, legalName: true }))}
                      />
                      {billingLegalNameError ? (
                        <p id={`billing-legal-name-error-${organizationId}`} role="alert" className="mt-1 font-semibold text-club-due">
                          {billingLegalNameError}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor={`billing-tax-id-${organizationId}`} className="font-semibold">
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
                        className={`mt-1.5 ${fieldClass}`}
                        value={billingTaxId}
                        aria-invalid={billingTaxIdError ? true : undefined}
                        aria-describedby={billingTaxIdError ? `billing-tax-id-error-${organizationId}` : undefined}
                        onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setBillingTaxId(event.target.value); }}
                        onBlur={() => setBillingTouched((touched) => ({ ...touched, taxId: true }))}
                      />
                      {billingTaxIdError ? (
                        <p id={`billing-tax-id-error-${organizationId}`} role="alert" className="mt-1 font-semibold text-club-due">
                          {billingTaxIdError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
                <label className="mt-5 flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    required
                    className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
                    checked={immediateStartConsent}
                    onChange={(event) => { if (!pendingCommandRef.current && !actionInFlight.current) setImmediateStartConsent(event.target.checked); }}
                  />
                  <span>{IMMEDIATE_START_CONSENT_TEXT}</span>
                </label>
                <p className="mt-3 text-club-soft">
                  Al contratar aceptas los{" "}
                  <a href="/terminos" target="_blank" rel="noreferrer" className="font-semibold underline">términos y condiciones</a>
                  {" "}y el{" "}
                  <a href="/contrato-datos" target="_blank" rel="noreferrer" className="font-semibold underline">contrato de datos</a>.
                </p>
              </fieldset>
            ) : null}
                    <ClubButton
                      className="mt-6 w-full"
                      onClick={() => void startCheckout(code)}
                      disabled={!available || !stateIsCurrent || busyAction !== null}
                    >
                      {checkoutButtonLabel}
                    </ClubButton>
                      </details>
                    ) : (
                    <ClubButton
                      className="mt-6 w-full"
                      onClick={() => void startCheckout(code)}
                      disabled={!available || !stateIsCurrent || busyAction !== null}
                    >
                      {checkoutButtonLabel}
                    </ClubButton>
                    )}
                  </article>
                );
              })}
            </div>

            {trial?.eligible === false && trial.nextEligibleAt ? (
              <p className="mt-4 text-club-soft">
                La prueba podrá volver a solicitarse desde {formatDate(trial.nextEligibleAt) ?? "la fecha indicada"}.
              </p>
            ) : null}
          </section>
        ) : null}

        {currentSnapshot ? (
          <aside className="rounded-[26px] bg-club-fill p-5 sm:p-6">
            <h3 className="text-xl font-bold">¿Tienes más de una sede?</h3>
            <p className="mt-1 text-club-soft">La primera sede está incluida. Cada sede adicional cuesta 20 €/mes o 200 €/año, IVA incluido; el importe se ajusta al número de sedes activas.</p>
          </aside>
        ) : null}

        {currentSnapshot && syncIsReady && currentLoadState.status === "ready" ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-club-soft">
              Datos al día. Aquí no se ven datos de tarjeta.
            </p>
            <ClubButton
              tone="soft"
              className="mt-3"
              onClick={refresh}
              disabled={busyAction !== null}
            >
              Actualizar estado
            </ClubButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
