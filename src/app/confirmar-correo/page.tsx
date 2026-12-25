import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { Button } from "@/components/ui/button";
import { EMAIL_LINK_COOKIE, emailLinkFromCookie } from "@/lib/auth/email-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sigue desde tu correo",
  robots: { index: false, follow: false },
};

const SAID = {
  email: {
    title: "Confirma tu correo",
    description: "Pulsa el botón y tu cuenta queda lista.",
    action: "Confirmar mi correo",
    notMe: "¿No has creado tú esta cuenta? Cierra esta página y no pulses nada.",
  },
  recovery: {
    title: "Elige una contraseña nueva",
    description: "Pulsa el botón y escribe otra contraseña para tu cuenta.",
    action: "Seguir",
    notMe: "¿No lo has pedido tú? Cierra esta página: tu contraseña sigue igual.",
  },
} as const;

/** The stop between an email and the account: only this button uses up the link. */
export default async function ConfirmFromEmailPage() {
  const link = emailLinkFromCookie((await cookies()).get(EMAIL_LINK_COOKIE)?.value);
  if (!link) redirect("/auth/login?error=callback_failed");
  const said = SAID[link.type];
  return (
    <AuthPageShell
      title={said.title}
      description={said.description}
      footer={
        <Link href="/auth/login" className="font-semibold text-zaltyko-indigo hover:underline">
          Volver a iniciar sesión
        </Link>
      }
      sideTitle="Ya casi está"
      sideDescription="Has llegado desde un correo de Zaltyko."
      highlights={["El enlace sirve una vez.", "Caduca por seguridad."]}
    >
      <form method="post" action="/auth/confirm" className="space-y-4">
        <Button type="submit" className="w-full">
          {said.action}
        </Button>
        <p className="text-sm">{said.notMe}</p>
      </form>
    </AuthPageShell>
  );
}
