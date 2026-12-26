import Link from "next/link";

import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { CoachLibrary, type CoachLibraryProps } from "./CoachLibrary";

/** Never a blank page: where there is no rhythmic edition yet, whoever coaches only rhythmic is told so. */
export function CoachLibraryScreen({
  disciplines,
  animations,
  onlyRhythmic,
}: Pick<CoachLibraryProps, "disciplines" | "animations"> & { onlyRhythmic: boolean }) {
  const missing = onlyRhythmic && !disciplines.includes("rhythmic");
  if (!disciplines.length || missing) {
    return (
      <EmptyStage
        of="entrenadora"
        as="h1"
        title={missing ? "La de rítmica aún no está" : "La biblioteca no se puede abrir ahora"}
        className="mt-2"
        actions={
          <ClubButton asChild>
            <Link href={`${COACH_HOME}/planes/nuevo`}>Hacer un plan</Link>
          </ClubButton>
        }
      >
        <p>
          {missing
            ? "De momento solo hay elementos de artística. Tus planes de rítmica sí los puedes hacer, con sus aparatos."
            : "Inténtalo dentro de un rato. Tus planes sí se pueden abrir."}
        </p>
      </EmptyStage>
    );
  }
  return (
    <>
      <p className="mb-2.5 font-semibold text-club-soft">Biblioteca de elementos</p>
      <CoachLibrary as="h1" disciplines={disciplines} animations={animations} />
    </>
  );
}
