"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FAMILY_INVITATION_PATH } from "@/lib/auth/family-invitation-fragment";

const INVITATION_PATHS = ["/staff/accept", FAMILY_INVITATION_PATH];
/** Written by `mobile/app/entrar.tsx`. */
const APP_NEXT_PATH = "/auth/redirect?origen=app";

export function ResetPasswordForm({ nextPath }: { nextPath: string }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  /** She asked from the app of the phone: her club is there, and this window is easy to take for it. */
  const fromApp = nextPath === APP_NEXT_PATH;
  /** The invitation waits in the other tab: its secret is not here, so there is nothing to continue to. */
  const fromInvitation = INVITATION_PATHS.includes(nextPath);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/new-password", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const answer = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (response.ok && answer?.ok === true) setSaved(true);
      else setError(answer?.message ?? "No pudimos cambiar la contraseña. Inténtalo otra vez.");
    } catch {
      setError("No pudimos cambiar la contraseña. Inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPageShell
      title={saved ? "Contraseña cambiada" : "Crea una contraseña nueva"}
      description={
        saved
          ? "Hemos cerrado la cuenta en los demás móviles y ordenadores."
          : "Elige una contraseña de al menos 8 caracteres."
      }
      footer={
        saved ? null : (
          <Link
            href="/auth/login"
            className="font-semibold text-zaltyko-indigo hover:underline"
          >
            Volver a iniciar sesión
          </Link>
        )
      }
      sideTitle="Protege tu cuenta"
      sideDescription="La nueva contraseña sustituirá a la anterior para acceder a Zaltyko."
      highlights={[
        "Usa al menos 8 caracteres.",
        "Escríbela dos veces para confirmar.",
        "No compartas el enlace de recuperación.",
      ]}
    >
      {saved ? (
        <div className="space-y-4">
          <p
            role="status"
            aria-live="polite"
            className="text-sm text-emerald-800"
          >
            La contraseña se actualizó correctamente.
          </p>
          {fromInvitation ? (
            <p className="text-sm">
              Vuelve a tu invitación: sigue abierta en la otra pestaña. Si la cerraste, toca otra vez el enlace que te
              pasó tu club.
            </p>
          ) : fromApp ? (
            <>
              <p className="text-sm">Vuelve a la app de Zaltyko y entra con tu correo y la contraseña nueva.</p>
              <Button asChild className="w-full">
                <a href="zaltyko://entrar">Abrir la app</a>
              </Button>
              <Link href={nextPath} className="block text-center text-sm font-semibold text-zaltyko-indigo hover:underline">
                Seguir en la web
              </Link>
            </>
          ) : (
            <Button asChild className="w-full">
              <Link href={nextPath}>Continuar</Link>
            </Button>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-password">Contraseña nueva</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-new-credential">Repite la contraseña</Label>
            <Input
              id="confirm-new-credential"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Guardando…" : "Guardar contraseña nueva"}
          </Button>
        </form>
      )}
    </AuthPageShell>
  );
}
