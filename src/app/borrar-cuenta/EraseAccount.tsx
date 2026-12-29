"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { ClubButton } from "@/components/club/controls";
import { ClubRequestError, clubRequest, errorText } from "@/lib/club-ui/request";
import { hasOfflineAttendanceData } from "@/lib/offline-attendance/sign-out";
import { createClient } from "@/lib/supabase/client";

const HERE = "/auth/login?next=/borrar-cuenta";

/** Lists kept in this browser that never reached the club. */
const offline = () => import("@/lib/offline-attendance/runtime");

/** Ends the session of this browser. The account may be gone already, so an error changes nothing. */
const leave = () =>
  createClient()
    .auth.signOut({ scope: "local" })
    .catch(() => undefined);

export function EraseAccount({ email }: { email: string }) {
  const field = useId();
  const done = useRef<HTMLHeadingElement>(null);
  const pressed = useRef(false);
  const [written, setWritten] = useState("");
  const [state, setState] = useState<"asking" | "busy" | "erased" | "signed-out">("asking");
  const [error, setError] = useState("");
  const same = written.trim().toLowerCase() === email.toLowerCase();

  useEffect(() => {
    if (state === "erased") done.current?.focus();
  }, [state]);

  async function erase(event: FormEvent) {
    event.preventDefault();
    if (!same || pressed.current) return;
    pressed.current = true;
    setState("busy");
    setError("");
    const kept = hasOfflineAttendanceData();
    try {
      if (kept) {
        const { pendingAttendanceCount, syncPendingAttendance } = await offline();
        // After erasing nobody can send them any more.
        await Promise.race([syncPendingAttendance().catch(() => null), new Promise((resolve) => setTimeout(resolve, 4000))]);
        if ((await pendingAttendanceCount()) && !window.confirm("Hay una lista guardada en este aparato que no se ha enviado al club. Si borras la cuenta, se pierde. ¿Seguir?")) {
          pressed.current = false;
          return setState("asking");
        }
      }
      await clubRequest("/api/v1/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: written.trim() }),
      });
      if (kept) await offline().then(({ clearOfflineAttendanceData }) => clearOfflineAttendanceData()).catch(() => undefined);
      await leave();
      setState("erased");
    } catch (cause) {
      pressed.current = false;
      if (cause instanceof ClubRequestError && cause.signedOut) return setState("signed-out");
      setError(errorText(cause));
      setState("asking");
    }
  }

  if (state === "signed-out") return <SignInAgain />;
  if (state === "erased") {
    return (
      <>
        <h2 ref={done} tabIndex={-1} className="text-xl font-bold outline-none">
          Tu cuenta está borrada
        </h2>
        <p className="mt-2">Gracias por el tiempo que has estado. Si tienes la aplicación en el móvil, ya puedes quitarla.</p>
        <ClubButton asChild tone="soft" className="mt-5 w-full">
          <Link href="/">Ir al inicio</Link>
        </ClubButton>
      </>
    );
  }
  return (
    <form onSubmit={erase}>
      <label htmlFor={field} className="block font-semibold">
        Para confirmarlo, escribe tu correo
      </label>
      <input
        id={field}
        type="email"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={written}
        placeholder={email}
        disabled={state === "busy"}
        onChange={(event) => setWritten(event.target.value)}
        className="mt-2 min-h-12 w-full rounded-[14px] border border-club-line bg-club-bg px-4 text-base text-club-ink"
      />
      <p role="alert" className="mt-3 font-semibold text-club-due empty:hidden">
        {error}
      </p>
      <ClubButton type="submit" tone="danger" className="mt-5 w-full" disabled={!same || state === "busy"}>
        {state === "busy" ? "Borrando…" : "Borrar mi cuenta para siempre"}
      </ClubButton>
    </form>
  );
}

export function SignInAgain() {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p>Por seguridad, entra otra vez para confirmar que eres tú.</p>
      <ClubButton
        className="mt-4 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await leave();
          window.location.assign(HERE);
        }}
      >
        {busy ? "Un momento…" : "Entrar otra vez"}
      </ClubButton>
    </>
  );
}
