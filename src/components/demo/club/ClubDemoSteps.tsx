import Link from "next/link";

import { ClubButton } from "@/components/club/controls";

import { CLUB_DEMO_STEPS, type ClubDemoStep } from "./steps";

/** What to look at next and, at the end, the way to a club of one's own. */
export function ClubDemoSteps({ current }: { current: ClubDemoStep }) {
  const next = CLUB_DEMO_STEPS[CLUB_DEMO_STEPS.findIndex(({ key }) => key === current) + 1];
  return (
    <nav
      aria-label="Recorrido de la demo"
      className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[26px] bg-club-fill p-5 lg:p-7"
    >
      <p className="min-w-[230px] flex-1">
        <b className="block font-club-display text-2xl font-bold leading-tight">
          {next ? next.invite : "Esto es todo. Ahora, con tu club"}
        </b>
        <span className="mt-1 block text-club-soft">
          {next
            ? "O entra por el menú: puedes tocarlo todo."
            : "Pega tu lista de gimnastas y pasa la primera lista hoy."}
        </span>
      </p>
      <p className="flex flex-wrap gap-2">
        {next ? (
          <ClubButton asChild className="bg-club-ink text-club-bg">
            <Link href={next.href}>Seguir</Link>
          </ClubButton>
        ) : null}
        <ClubButton asChild tone={next ? "ghost" : "go"}>
          <Link href="/auth/register?role=owner" data-demo-cta={next ? "recorrido" : "final-recorrido"}>
            Crear mi club gratis
          </Link>
        </ClubButton>
        {next ? null : (
          <ClubButton asChild tone="ghost">
            <Link href="/demo">Volver a empezar</Link>
          </ClubButton>
        )}
      </p>
    </nav>
  );
}
