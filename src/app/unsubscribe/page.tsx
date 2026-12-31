"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

import { ClubButton } from "@/components/club/controls";
import { EntryShell } from "@/components/club/entry/EntryShell";

type Status = "idle" | "loading" | "success" | "error";

interface ApiError {
  ok: false;
  error: string;
  message?: string;
}

interface ApiSuccess {
  ok: true;
  data?: Record<string, unknown>;
}

type ApiResponse = ApiSuccess | ApiError;

/**
 * Pagina publica `/unsubscribe` (ZAL-324 Gap 5).
 *
 * Flujo:
 *   1. URL llega con `?token=...` (firmado en `email-link-token.ts`).
 *   2. GET `/api/unsubscribe?token=...` para validar; si invalido, mostrar
 *      mensaje y link a soporte.
 *   3. Usuario confirma el boton "Darme de baja".
 *   4. POST `/api/unsubscribe { token, source: "footer" }`.
 *   5. Mostrar confirmacion final con link a `/preferences` (RGPD: opcion
 *      a reducir frecuencia sin perder todo).
 */
function UnsubscribeInner() {
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get("token") ?? "", [searchParams]);

  const [status, setStatus] = useState<Status>("idle");
  const [email, setEmail] = useState<string | null>(null);
  const [sequenceOnly, setSequenceOnly] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMessage("Falta el enlace de baja. Ábrelo desde el correo.");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    void fetch(`/api/unsubscribe?token=${encodeURIComponent(token)}`, {
      method: "GET",
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as ApiResponse | null;
        if (cancelled) return;
        if (res.ok && body?.ok && body.data && typeof body.data.email === "string") {
          setEmail(body.data.email);
          setSequenceOnly(body.data.purpose === "unsubscribe_onboarding");
          setStatus("idle");
        } else {
          setStatus("error");
          setErrorMessage(
            (body && !body.ok && body.message) ||
              "El enlace de baja no vale o ha caducado."
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage("No se ha podido comprobar el enlace. Inténtalo de nuevo.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const onConfirm = async () => {
    setStatus("loading");
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/unsubscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, source: "footer" }),
      });
      const body = (await res.json().catch(() => null)) as ApiResponse | null;
      if (res.ok && body?.ok) {
        setStatus("success");
      } else {
        setStatus("error");
        setErrorMessage(
          (body && !body.ok && body.message) ||
            "No hemos podido darte de baja. Inténtalo de nuevo."
        );
      }
    } catch {
      setStatus("error");
      setErrorMessage("No hay conexión. Inténtalo de nuevo.");
    }
  };

  return (
    <EntryShell
      title={status === "success" ? "Ya no te escribimos" : "Dejar de recibir correos"}
      description={email && status !== "success" ? <p>Vas a dar de baja {email}.</p> : null}
      backHref="/"
      backLabel="Ir al inicio"
    >
      {status === "loading" && !email ? <p role="status">Comprobando el enlace…</p> : null}

      {status === "error" && !email ? (
        <div role="alert">
          <p className="font-semibold">No hemos podido comprobar tu enlace.</p>
          {errorMessage ? <p className="mt-1">{errorMessage}</p> : null}
          <p className="mt-3">
            Los enlaces duran 30 días. Pide uno nuevo desde el pie del último correo o <Link href="/contact">escríbenos</Link>.
          </p>
        </div>
      ) : null}

      {email && status !== "success" ? (
        <>
          {sequenceOnly ? (
            <p>Dejarás de recibir los correos para poner en marcha tu club. Los demás te seguirán llegando.</p>
          ) : (
            <p>
              Te mandaremos un correo para confirmarlo. Si solo quieres recibir menos,{" "}
              <a href={`/preferences?token=${encodeURIComponent(token)}`}>elige qué correos quieres</a>.
            </p>
          )}
          {errorMessage ? (
            <p role="alert" className="mt-3 font-semibold text-club-due">
              {errorMessage}
            </p>
          ) : null}
          <ClubButton
            tone="go"
            className="mt-6 w-full"
            disabled={status === "loading"}
            onClick={() => void onConfirm()}
          >
            {status === "loading" ? "Un momento…" : "Darme de baja"}
          </ClubButton>
        </>
      ) : null}

      {status === "success" ? (
        <p role="status">
          {sequenceOnly
            ? "No te enviaremos más correos de puesta en marcha. Los avisos de tu club te siguen llegando."
            : "Solo te llegarán los correos necesarios para usar el servicio: cobros, seguridad y enlaces para entrar."}{" "}
          Si ha sido un error, <Link href="/contact">escríbenos</Link>.
        </p>
      ) : null}
    </EntryShell>
  );
}


/**
 * Suspense boundary requerido: useSearchParams() no puede prerenderizarse
 * estaticamente sin el (missed-suspense-with-csr-bailout).
 */
export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <EntryShell title="Dejar de recibir correos" backHref="/" backLabel="Ir al inicio">
          <p role="status">Comprobando el enlace…</p>
        </EntryShell>
      }
    >
      <UnsubscribeInner />
    </Suspense>
  );
}
