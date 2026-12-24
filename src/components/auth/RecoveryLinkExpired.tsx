"use client";

import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { useRecoveryEmail } from "@/components/invitations/useRecoveryEmail";
import { Button } from "@/components/ui/button";

/** She is signed in, but the link of the email no longer counts: one press sends another. */
export function RecoveryLinkExpired({ nextPath }: { nextPath: string }) {
  const { state, send } = useRecoveryEmail(nextPath);
  return (
    <AuthPageShell
      title="El enlace ha caducado"
      description="Los enlaces duran unos minutos y sirven una vez. Te mandamos otro: ábrelo en cuanto llegue."
      footer={null}
      sideTitle="Protege tu cuenta"
      sideDescription="Solo quien lee tu correo puede elegir la contraseña."
      highlights={["El enlace dura unos minutos.", "Ábrelo en este mismo móvil u ordenador."]}
    >
      <div className="space-y-4">
        {state === "asked" ? (
          <p role="status" className="text-sm">
            Te lo hemos mandado al correo de tu cuenta. Ábrelo ahora, en este mismo móvil u ordenador.
          </p>
        ) : null}
        {state === "wait" || state === "failed" ? (
          <p role="alert" className="text-sm text-red-700">
            {state === "wait"
              ? "Has pedido varios correos seguidos. Espera unos minutos."
              : "No hemos podido mandar el correo. Prueba otra vez en unos minutos."}
          </p>
        ) : null}
        <Button type="button" className="w-full" disabled={state === "sending"} onClick={send}>
          {state === "sending" ? "Un momento…" : "Mándame otro correo"}
        </Button>
      </div>
    </AuthPageShell>
  );
}
