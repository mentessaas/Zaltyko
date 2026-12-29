import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { ClubButton } from "@/components/club/controls";
import { EntryShell } from "@/components/club/entry/EntryShell";
import { readSessionStart } from "@/lib/auth/session-start";
import { createClient } from "@/lib/supabase/server";
import { getOwnAccount, isRecentSignIn } from "@/modules/data-rights/application/own-account";

import { EraseAccount, SignInAgain } from "./EraseAccount";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Borrar tu cuenta",
  description: "Borra tu cuenta de Zaltyko y tus datos de acceso.",
  robots: { index: false },
};

/** Where the app and the stores send whoever wants to leave: it explains it without a session and does it with one. */
export default async function EraseAccountPage() {
  const supabase = await createClient(await cookies());
  const { data } = await supabase.auth.getUser();
  const account = data.user ? await getOwnAccount(data.user.id) : null;
  const recent = account !== null && isRecentSignIn(await readSessionStart(supabase, data.user!.id));

  return (
    <EntryShell
      title="Borrar tu cuenta"
      description={account ? <p>Es la cuenta de {account.email}.</p> : null}
      backHref={account ? "/auth/redirect" : "/"}
      backLabel={account ? "Volver" : "Ir al inicio"}
    >
      <ul className="list-disc space-y-2 pl-5">
        <li>Se borran tu acceso, tu perfil, tu foto y tus avisos. No se puede deshacer.</li>
        <li>Dejas de estar en los clubes donde entrenas y en los de tu familia.</li>
        <li>Lo que el club tiene apuntado, como las listas, las cuotas o la ficha de una gimnasta, es del club. Pídele a él que lo borre.</li>
      </ul>
      <div className="mt-6">
        {!account ? (
          <>
            <ClubButton asChild className="w-full">
              <Link href="/auth/login?next=/borrar-cuenta">Entrar para borrarla</Link>
            </ClubButton>
            <p className="mt-4">
              Si no puedes entrar, escríbenos a <a href="mailto:hola@zaltyko.com">hola@zaltyko.com</a> desde el correo de tu cuenta.
            </p>
          </>
        ) : account.clubs.length ? (
          <>
            <h2 className="text-xl font-bold">Antes, cierra tu club</h2>
            <p className="mt-2">
              Eres la única persona que dirige {new Intl.ListFormat("es").format(account.clubs.map(({ name }) => name))}. A los 30 días de
              cerrarlo se borran el club y también tu cuenta, si no la usas para nada más. Si ya lo has pedido, solo tienes que esperar.
            </p>
            {account.clubs.map(({ id, name }) => (
              <ClubButton asChild key={id} className="mt-4 w-full">
                <Link href={`/owner/subscription?${new URLSearchParams({ organizationId: id })}`}>Ir a cerrar {name}</Link>
              </ClubButton>
            ))}
          </>
        ) : recent ? (
          <EraseAccount email={account.email} />
        ) : (
          <SignInAgain />
        )}
      </div>
    </EntryShell>
  );
}
