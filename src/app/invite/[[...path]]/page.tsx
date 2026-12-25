import type { Metadata } from "next";
import Link from "next/link";

import { InvitationPageShell } from "@/components/invitations/InvitationPageShell";

export const metadata: Metadata = {
  title: "Esta invitación ya no vale",
  description: "Pide a tu club que te mande otra.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Every link of the invitations of the old panel (`/invite/*` and `/auth/invite`)
 * ends here. It reads nothing of the link, so it says the same to everybody.
 */
export default function RetiredInvitationPage() {
  return (
    <InvitationPageShell
      eyebrow="Invitación"
      title="Esta invitación ya no vale"
      description="Es de una versión anterior de Zaltyko. Pide a tu club que te mande otra: te pasará un enlace nuevo."
      backLabel="Entrar"
      form={
        <p className="leading-relaxed">
          ¿Ya entrabas en tu club? No hace falta otra invitación:{" "}
          <Link href="/auth/login" prefetch={false} className="font-semibold underline underline-offset-4">
            entra como siempre
          </Link>
          .
        </p>
      }
    />
  );
}
