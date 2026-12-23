"use client";

import { useEffect, useRef, useState } from "react";

import { parseOwnerSetupReceipt } from "@/components/owner-dashboard/owner-setup-response";
import {
  OPERATIONAL_CURRENCIES,
  resolveAdministrativeMarket,
  type OperationalCurrency,
} from "@/modules/organizations/domain/administrative-market-capabilities";

export function isOperationalCurrency(value: unknown): value is OperationalCurrency {
  return typeof value === "string" && (OPERATIONAL_CURRENCIES as readonly string[]).includes(value);
}

export type BootstrapRequest = {
  organizationName: string;
  locationName: string;
  primaryDiscipline: string;
  additionalDisciplines: string[];
  complementaryActivities: string[];
  customActivityName?: string;
  countryCode: string;
  defaultCurrency?: OperationalCurrency;
  timezone?: string;
  contractualAcceptance?: { accepted: true; policyVersion: string };
};

type RetryRequest = {
  key: string;
  body: BootstrapRequest;
  serializedBody: string;
  ownerUserId: string | null;
};

const RETRY_STORAGE_VERSION = 1;

function retryStorageKey(ownerUserId: string) {
  return "zaltyko-owner-bootstrap-retry:v1:" + ownerUserId;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isBootstrapRequest(value: unknown): value is BootstrapRequest {
  if (!isRecord(value)) return false;
  const allowedKeys = [
    "organizationName",
    "locationName",
    "primaryDiscipline",
    "additionalDisciplines",
    "complementaryActivities",
    "customActivityName",
    "countryCode",
    "defaultCurrency",
    "timezone",
    "contractualAcceptance",
  ];
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) return false;
  if (
    typeof value.organizationName !== "string" ||
    value.organizationName.length < 2 ||
    value.organizationName.length > 120 ||
    typeof value.locationName !== "string" ||
    value.locationName.length < 2 ||
    value.locationName.length > 120 ||
    (value.primaryDiscipline !== "artistic" && value.primaryDiscipline !== "rhythmic") ||
    !isStringArray(value.additionalDisciplines) ||
    !isStringArray(value.complementaryActivities) ||
    (value.customActivityName !== undefined &&
      (typeof value.customActivityName !== "string" || value.customActivityName.length > 80)) ||
    typeof value.countryCode !== "string"
  ) {
    return false;
  }
  if (
    value.additionalDisciplines.some((discipline) => discipline !== "artistic" && discipline !== "rhythmic") ||
    value.complementaryActivities.some(
      (activity) => !["aerial_silks", "aerial_hoop", "dance", "physical_conditioning"].includes(activity)
    )
  ) {
    return false;
  }

  const market = resolveAdministrativeMarket(value.countryCode);
  if (!market) return false;
  if (value.defaultCurrency !== undefined) {
    if (!isOperationalCurrency(value.defaultCurrency) || !market.currencies.includes(value.defaultCurrency)) {
      return false;
    }
  }
  if (
    value.timezone !== undefined &&
    (typeof value.timezone !== "string" || !market.timezones.includes(value.timezone))
  ) {
    return false;
  }
  if (
    (value.countryCode === "MX" || market.tier === "general") &&
    (!value.defaultCurrency || typeof value.timezone !== "string")
  ) {
    return false;
  }
  if (value.contractualAcceptance !== undefined) {
    if (
      !isRecord(value.contractualAcceptance) ||
      !hasExactKeys(value.contractualAcceptance, ["accepted", "policyVersion"]) ||
      value.contractualAcceptance.accepted !== true ||
      typeof value.contractualAcceptance.policyVersion !== "string" ||
      value.contractualAcceptance.policyVersion.length < 1 ||
      value.contractualAcceptance.policyVersion.length > 64
    ) {
      return false;
    }
  }
  return true;
}

function parseStoredRetry(value: string, ownerUserId: string): RetryRequest | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (
    !isRecord(parsed) ||
    !hasExactKeys(parsed, ["version", "ownerUserId", "key", "serializedBody"]) ||
    parsed.version !== RETRY_STORAGE_VERSION ||
    parsed.ownerUserId !== ownerUserId ||
    typeof parsed.key !== "string" ||
    parsed.key.length < 8 ||
    parsed.key.length > 150 ||
    typeof parsed.serializedBody !== "string"
  ) {
    return null;
  }

  let body: unknown;
  try {
    body = JSON.parse(parsed.serializedBody);
  } catch {
    return null;
  }
  if (!isBootstrapRequest(body) || JSON.stringify(body) !== parsed.serializedBody) {
    return null;
  }

  return {
    key: parsed.key,
    body,
    serializedBody: parsed.serializedBody,
    ownerUserId,
  };
}

interface OwnerBootstrapOptions {
  ownerUserId?: string;
  /** The form starts again: empty, or with an attempt whose answer was lost. */
  onReset: (restored: BootstrapRequest | null) => void;
  onCreated: (organizationId: string) => void;
}

/**
 * Creating the club once and only once. An attempt whose answer was lost is
 * kept for this account and this tab, and repeated exactly as it was sent.
 */
export function useOwnerBootstrap({ ownerUserId, ...callbacks }: OwnerBootstrapOptions) {
  const onReset = useRef(callbacks.onReset);
  const onCreated = useRef(callbacks.onCreated);
  onReset.current = callbacks.onReset;
  onCreated.current = callbacks.onCreated;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const [retryRequest, setRetryRequest] = useState<RetryRequest | null>(null);
  const [restoredOwnerUserId, setRestoredOwnerUserId] = useState<string | null>(null);
  const [persistenceNotice, setPersistenceNotice] = useState<string | null>(null);
  const restorePending = Boolean(ownerUserId && restoredOwnerUserId !== ownerUserId);
  const activeRetryRequest = retryRequest?.ownerUserId === (ownerUserId ?? null) ? retryRequest : null;

  useEffect(() => {
    idempotencyKey.current = null;
    setRetryRequest(null);
    setError(null);
    setPersistenceNotice(null);

    if (!ownerUserId) {
      onReset.current(null);
      setRestoredOwnerUserId(null);
      return;
    }

    let restored: RetryRequest | null = null;
    let notice: string | null = null;
    try {
      const stored = sessionStorage.getItem(retryStorageKey(ownerUserId));
      if (stored) {
        restored = parseStoredRetry(stored, ownerUserId);
        if (!restored) {
          sessionStorage.removeItem(retryStorageKey(ownerUserId));
          notice =
            "No pudimos validar un intento guardado. No lo enviaremos automáticamente; comprueba si la academia ya se creó antes de iniciar otro.";
        }
      }
    } catch {
      notice = "No pudimos comprobar los intentos guardados de esta pestaña. No reintentaremos nada automáticamente.";
    }

    if (restored) {
      idempotencyKey.current = restored.key;
      setRetryRequest(restored);
    }
    onReset.current(restored?.body ?? null);
    setPersistenceNotice(notice);
    setRestoredOwnerUserId(ownerUserId);
  }, [ownerUserId]);

  function clearStoredRetry() {
    if (!ownerUserId) return true;
    try {
      sessionStorage.removeItem(retryStorageKey(ownerUserId));
      return true;
    } catch {
      return false;
    }
  }

  async function sendBootstrap(key: string, body: BootstrapRequest, serializedBody = JSON.stringify(body)) {
    setPending(true);
    setError(null);
    const request: RetryRequest = {
      key,
      body,
      serializedBody,
      ownerUserId: ownerUserId ?? null,
    };
    setRetryRequest(request);
    if (ownerUserId) {
      try {
        sessionStorage.setItem(
          retryStorageKey(ownerUserId),
          JSON.stringify({
            version: RETRY_STORAGE_VERSION,
            ownerUserId,
            key,
            serializedBody,
          })
        );
        setPersistenceNotice(null);
      } catch {
        setPersistenceNotice(
          "El navegador bloqueó el guardado del intento; el reintento solo se conserva mientras esta página permanezca abierta."
        );
      }
    } else {
      setPersistenceNotice(
        "Este intento solo se conserva mientras esta página permanezca abierta; no se guardará entre recargas."
      );
    }
    let responseFailureMessage: string | null = null;
    try {
      const response = await fetch("/api/v1/organizations/bootstrap", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": key,
        },
        body: serializedBody,
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as {
          detail?: string;
        } | null;
        const resultUncertain = response.status >= 500 || response.status === 401 || response.status === 403;
        if (!resultUncertain) {
          idempotencyKey.current = null;
          setRetryRequest(null);
          const storedRetryCleared = clearStoredRetry();
          setPersistenceNotice(
            storedRetryCleared
              ? null
              : "No pudimos borrar el recibo local del intento definitivo. Si se restaura, se conservará su misma clave."
          );
        }
        responseFailureMessage =
          response.status >= 500
            ? "No podemos confirmar si se creó el espacio. Reintenta este mismo envío; conservaremos los datos para evitar duplicados."
            : resultUncertain
              ? "No podemos confirmar el resultado de este envío. Reintenta el mismo intento; conservaremos los datos y la clave para evitar duplicados."
              : (problem?.detail ?? "No se ha podido crear el espacio.");
        throw new Error(responseFailureMessage);
      }
      const result = parseOwnerSetupReceipt(await response.json());
      if (!result) {
        throw new Error("La respuesta no contiene un recibo de alta válido.");
      }
      idempotencyKey.current = null;
      setRetryRequest(null);
      const storedRetryCleared = clearStoredRetry();
      setPersistenceNotice(
        storedRetryCleared
          ? null
          : "No pudimos borrar un dato guardado en este navegador. Si vuelve, se repetirá el mismo envío sin duplicar nada."
      );
      onCreated.current(result.organizationId);
    } catch {
      setError(
        responseFailureMessage ??
          "No podemos confirmar si se creó el espacio. Reintenta este mismo envío; conservaremos los datos para evitar duplicados."
      );
      setPending(false);
    }
  }

  /** Repeats the attempt kept, exactly as it was sent. */
  async function retry() {
    if (!activeRetryRequest) return;
    await sendBootstrap(activeRetryRequest.key, activeRetryRequest.body, activeRetryRequest.serializedBody);
  }

  async function create(body: BootstrapRequest) {
    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;
    await sendBootstrap(key, body);
  }

  return { pending, error, setError, activeRetryRequest, restorePending, persistenceNotice, retry, create };
}
