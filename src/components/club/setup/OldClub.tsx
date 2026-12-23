import { OwnerSignOutButton } from "@/components/owner-dashboard/OwnerSignOutButton";

import { ClubButton } from "../controls";
import { EntryShell } from "../entry/EntryShellLazy";
import { HELP_EMAIL } from "../help/answers";

/** An email that already says who writes and what for. Hers: it leaves from her own mail. */
export function oldClubMail(email: string | null | undefined): string {
  const lines = [
    "Hola:",
    "",
    "Mi cuenta es de la versión anterior de Zaltyko y quiero seguir con mi academia.",
    ...(email ? [`Entro con ${email}.`] : []),
    "",
    "Mi academia se llama: ",
  ];
  return `mailto:${HELP_EMAIL}?subject=${encodeURIComponent("Seguir con mi academia en Zaltyko")}&body=${encodeURIComponent(lines.join("\n"))}`;
}

/** An account of the version before this one: a new club would leave its data behind, so a person looks at it. */
export function OldClub({ email }: { email?: string | null }) {
  return (
    <EntryShell
      title="Tu cuenta ya tiene una academia"
      description="Es de la versión anterior de Zaltyko. Para no perder tus datos no creamos otra: escríbenos y la revisamos contigo."
      backHref="/"
      backLabel="Volver"
    >
      <div className="grid justify-items-start gap-3">
        <ClubButton asChild>
          <a href={oldClubMail(email)}>Escribir un correo</a>
        </ClubButton>
        <p className="text-club-soft">
          También puedes escribir a <span className="font-semibold text-club-ink">{HELP_EMAIL}</span>.
        </p>
        <OwnerSignOutButton className="mt-2 inline-flex min-h-12 items-center font-semibold underline underline-offset-4" />
      </div>
    </EntryShell>
  );
}
