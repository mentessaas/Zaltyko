import type { Metadata } from "next";
import Link from "next/link";

import { InvitationPageShell } from "@/components/invitations/InvitationPageShell";

export const metadata: Metadata = {
  title: "Tu correo nuevo",
  robots: { index: false, follow: false },
};

interface NewEmailPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Where the emails of a change of address end (`/auth/callback?email_change=1`). It only says how it went. */
export default async function NewEmailPage({ searchParams }: NewEmailPageProps) {
  const { falta, error } = await searchParams;
  const said = error
    ? {
        title: "Este enlace ya no sirve",
        description: "Ha caducado o ya se había usado. Si no llegaste a cambiar tu correo, sigues entrando con el de siempre.",
        next: "¿Quieres cambiarlo? Entra y pídelo otra vez en tu perfil.",
      }
    : falta
      ? {
          title: "Falta el otro correo",
          description: "Este ya está. Hemos escrito a tus dos direcciones, la de siempre y la nueva: abre también el otro correo y pulsa su enlace.",
          next: "Hasta entonces sigues entrando con el correo de siempre.",
        }
      : {
          title: "Ya tienes tu correo nuevo",
          description: "Desde ahora entras con él. Tu contraseña es la misma.",
          next: null,
        };
  return (
    <InvitationPageShell
      eyebrow="Tu cuenta"
      title={said.title}
      description={said.description}
      backLabel="Entrar"
      form={
        <div className="grid gap-3 leading-relaxed">
          {said.next ? <p>{said.next}</p> : null}
          <p>
            <Link href="/auth/login" prefetch={false} className="font-semibold underline underline-offset-4">
              Ir a mi club
            </Link>
          </p>
        </div>
      }
    />
  );
}
