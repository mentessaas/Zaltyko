"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { ClubButton } from "@/components/club/controls";
import { EntryShell } from "@/components/club/entry/EntryShell";

type Status = "loading" | "ready" | "saving" | "saved" | "error";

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

interface Prefs {
  transactional: boolean;
  marketing: boolean;
}

const OPTIONS = [
  {
    key: "transactional",
    name: "Los del servicio",
    text: "Cobros, recordatorios de clase y enlaces para entrar. Si los quitas, puedes perderte avisos importantes.",
  },
  {
    key: "marketing",
    name: "Novedades",
    text: "Lo nuevo de Zaltyko. Solo te las mandamos si lo marcas, y dejan de llegar en cuanto lo quitas.",
  },
] as const satisfies ReadonlyArray<{ key: keyof Prefs; name: string; text: string }>;

/**
 * Pagina publica `/preferences` (ZAL-324 Gap 5).
 * Espejo de `/unsubscribe` pero permite ajustar el consentimiento granular
 * (RGPD Art. 6(1)(a) marketing) sin perder los emails operativos.
 *
 * useSearchParams() exige un Suspense boundary para prerender estatico
 * (Next.js App Router). El export default envuelve PreferencesInner en <Suspense>.
 */
function PreferencesInner() {
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get("token") ?? "", [searchParams]);

  const [status, setStatus] = useState<Status>("loading");
  const [email, setEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Prefs>({ transactional: true, marketing: false });

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMessage("Falta el enlace. Ábrelo desde el correo.");
      return;
    }
    let cancelled = false;
    void fetch(`/api/preferences?token=${encodeURIComponent(token)}`, {
      method: "GET",
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as ApiResponse | null;
        if (cancelled) return;
        if (res.ok && body?.ok && body.data) {
          const data = body.data;
          if (typeof data.email === "string") {
            setEmail(data.email);
          }
          const current = data.current as Partial<Prefs> | undefined;
          if (current) {
            setPrefs({
              transactional:
                typeof current.transactional === "boolean"
                  ? current.transactional
                  : true,
              marketing:
                typeof current.marketing === "boolean" ? current.marketing : false,
            });
          }
          setStatus("ready");
        } else {
          setStatus("error");
          setErrorMessage(
            (body && !body.ok && body.message) ||
              "El enlace no vale o ha caducado."
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage("No se ha podido abrir. Inténtalo de nuevo.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const onSave = async (next: Prefs) => {
    setStatus("saving");
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/preferences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, prefs: next }),
      });
      const body = (await res.json().catch(() => null)) as ApiResponse | null;
      if (res.ok && body?.ok) {
        setPrefs(next);
        setStatus("saved");
      } else {
        setStatus("error");
        setErrorMessage(
          (body && !body.ok && body.message) ||
            "No se ha podido guardar. Inténtalo de nuevo."
        );
      }
    } catch {
      setStatus("error");
      setErrorMessage("No hay conexión. Inténtalo de nuevo.");
    }
  };

  const shell = { title: "Qué correos quieres", backHref: "/", backLabel: "Ir al inicio" };
  if (status === "loading") {
    return (
      <EntryShell {...shell}>
        <p role="status">Buscando lo que tienes elegido…</p>
      </EntryShell>
    );
  }

  // Without an address there is nothing to choose; with it, a failed save keeps what she had marked.
  if (status === "error" && !email) {
    return (
      <EntryShell {...shell}>
        <div role="alert">
          <p className="font-semibold">No hemos podido abrir tus preferencias.</p>
          {errorMessage ? <p className="mt-1">{errorMessage}</p> : null}
          <p className="mt-3">Pide un enlace nuevo desde el pie del último correo.</p>
        </div>
      </EntryShell>
    );
  }

  return (
    <EntryShell {...shell} description={email ? <p>Para {email}</p> : null}>
      <fieldset className="grid gap-3">
        <legend className="sr-only">Tipos de correo</legend>
        {OPTIONS.map(({ key, name, text }) => (
          <label key={key} className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={(event) => setPrefs((current) => ({ ...current, [key]: event.target.checked }))}
              className="mt-0.5 shrink-0"
              aria-describedby={`${key}-text`}
            />
            <span>
              <span className="block font-semibold">{name}</span>
              <span id={`${key}-text`} className="block">
                {text}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <ClubButton tone="go" className="mt-6 w-full" disabled={status === "saving"} onClick={() => void onSave(prefs)}>
        {status === "saving" ? "Guardando…" : "Guardar"}
      </ClubButton>
      <p role="status" className="mt-3 font-semibold empty:hidden">
        {status === "saved" ? "Guardado." : null}
      </p>
      {status === "error" ? (
        <p role="alert" className="mt-3 font-semibold text-club-due">
          {errorMessage}
        </p>
      ) : null}
      <p className="mt-5">
        <a href={`/unsubscribe?token=${encodeURIComponent(token)}`}>No quiero ninguno</a>
      </p>
    </EntryShell>
  );
}


/**
 * Suspense boundary requerido: useSearchParams() no puede prerenderizarse
 * estaticamente sin el (missed-suspense-with-csr-bailout).
 */
export default function PreferencesPage() {
  return (
    <Suspense
      fallback={
        <EntryShell title="Qué correos quieres" backHref="/" backLabel="Ir al inicio">
          <p role="status">Buscando lo que tienes elegido…</p>
        </EntryShell>
      }
    >
      <PreferencesInner />
    </Suspense>
  );
}
