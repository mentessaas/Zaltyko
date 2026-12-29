import Link from "next/link";

import { ClubButton } from "@/components/club/controls";
import { STAGES } from "@/components/club/EmptyStage";
import { Cloth, groupVars } from "@/components/club/Leotard";

import { CLUB_DEMO_STEPS, type ClubDemoStep } from "./steps";

/** Two of them have no stage of their own. */
const LOOK_OF = { hoy: "hoy", gimnastas: "gimnastas", horario: "horario", cobros: "cobros", semana: "hoy", temporada: "horario", familia: "familia" } as const;

/** What to look at next and, at the end, the way to a club of one's own. */
export function ClubDemoSteps({ current }: { current: ClubDemoStep }) {
  const next = CLUB_DEMO_STEPS[CLUB_DEMO_STEPS.findIndex(({ key }) => key === current) + 1];
  // In the colour of the part it leads to.
  const { look } = STAGES[LOOK_OF[next?.key ?? "familia"]];
  return (
    <nav
      aria-label="Recorrido de la demo"
      style={groupVars(look)}
      className="club-edge relative isolate mt-12 flex flex-wrap items-center gap-x-6 gap-y-4 overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] lg:p-7"
    >
      <Cloth look={look} />
      <p className="relative min-w-[230px] flex-1">
        <b className="block font-club-display text-2xl font-bold leading-tight">
          {next ? next.invite : "Esto es todo. Ahora, con tu club"}
        </b>
        <span className="mt-1 block">
          {next
            ? "O entra por el menú: puedes tocarlo todo."
            : "Pega tu lista de gimnastas y pasa la primera lista hoy."}
        </span>
      </p>
      <p className="relative flex flex-wrap gap-2">
        {next ? (
          <ClubButton asChild tone="onGroup">
            <Link href={next.href}>Seguir</Link>
          </ClubButton>
        ) : null}
        <ClubButton asChild tone={next ? "ghost" : "onGroup"} className={next ? "text-club-paper" : undefined}>
          <Link href="/auth/register?role=owner" data-demo-cta={next ? "recorrido" : "final-recorrido"}>
            Crear mi club gratis
          </Link>
        </ClubButton>
        {next ? null : (
          <ClubButton asChild tone="ghost" className="text-club-paper">
            <Link href="/demo">Volver a empezar</Link>
          </ClubButton>
        )}
      </p>
    </nav>
  );
}
