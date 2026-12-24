import Link from "next/link";

import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { CoachLibrary, type CoachLibraryProps } from "./CoachLibrary";

/** Never a blank page: whoever coaches only rhythmic is told that hers is not here yet. */
export function CoachLibraryScreen({
  disciplines,
  animations,
  onlyRhythmic,
}: Pick<CoachLibraryProps, "disciplines" | "animations"> & { onlyRhythmic: boolean }) {
  if (!disciplines.length || onlyRhythmic) {
    return (
      <EmptyStage
        of="entrenadora"
        as="h1"
        title={onlyRhythmic ? "La de rítmica aún no está" : "La biblioteca no se puede abrir ahora"}
        className="mt-2"
        actions={
          <ClubButton asChild>
            <Link href={`${COACH_HOME}/planes/nuevo`}>Hacer un plan</Link>
          </ClubButton>
        }
      >
        <p>
          {onlyRhythmic
            ? "De momento solo hay elementos de artística. Tus planes de rítmica sí los puedes hacer, con sus aparatos."
            : "Inténtalo dentro de un rato. Tus planes sí se pueden abrir."}
        </p>
      </EmptyStage>
    );
  }
  return (
    <>
      <h1 className="mb-3.5 text-[31px] font-bold lg:mb-[22px] lg:text-[40px]">Biblioteca de elementos</h1>
      <CoachLibrary disciplines={disciplines} animations={animations} />
    </>
  );
}
