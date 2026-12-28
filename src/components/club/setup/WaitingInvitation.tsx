import Link from "next/link";

import { OwnerSignOutButton } from "@/components/owner-dashboard/OwnerSignOutButton";
import type { WaitingInvitation as Waiting } from "@/modules/staff/application/waiting-invitation";

import { ClubButton } from "../controls";
import { EntryShell } from "../entry/EntryShellLazy";

/** She has an account and no club, and a club is waiting for her: she is not asked to set one up. */
export function WaitingInvitation({ club, to }: Waiting) {
  return (
    <EntryShell
      title={`Te espera ${club}`}
      description={`${to === "team" ? "Te ha invitado a su equipo." : "Te ha invitado a ver a tu gimnasta."} Ya tienes cuenta: vuelve a tocar el enlace que te pasaron, por WhatsApp o por correo, y pulsa «Aceptar».`}
      backHref="/"
      backLabel="Inicio"
    >
      <div className="grid justify-items-start gap-2">
        <p>¿Ya no tienes el enlace? Pide otro en el club: el anterior deja de valer.</p>
        <ClubButton asChild tone="soft" className="mt-2">
          <Link href="/owner/setup?nuevo=1">No, quiero crear mi club</Link>
        </ClubButton>
        <OwnerSignOutButton className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4" />
      </div>
    </EntryShell>
  );
}
