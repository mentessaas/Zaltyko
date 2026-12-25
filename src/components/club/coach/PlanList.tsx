import Link from "next/link";

import { COACH_HOME, type CoachPlanSummary } from "@/modules/coach-account/domain/coach-account";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { planCard, PlanFace } from "./PlanFace";

/** Her plans, the last one she touched first. */
export function PlanList({ name, plans }: { name: string; plans: readonly CoachPlanSummary[] }) {
  const create = (
    <ClubButton asChild>
      <Link href={`${COACH_HOME}/planes/nuevo`}>{plans.length ? "Nuevo plan" : "Hacer mi primer plan"}</Link>
    </ClubButton>
  );
  if (!plans.length) {
    return (
      <EmptyStage
        of="entrenadora"
        as="h1"
        title={`Hola, ${name.split(" ")[0]}`}
        className="mt-2"
        actions={
          <>
            {create}
            <ClubButton asChild tone="soft">
              <Link href={`${COACH_HOME}/biblioteca`}>Ver la biblioteca</Link>
            </ClubButton>
          </>
        }
      >
        <p>Prepara una clase por partes, con los elementos de la biblioteca, y llévala al gimnasio en el móvil o en papel.</p>
      </EmptyStage>
    );
  }
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 lg:mb-[22px]">
        <h1 className="text-[31px] font-bold lg:text-[40px]">Tus planes</h1>
        {create}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {plans.map((plan) => (
          <li key={plan.id}>
            <Link href={`${COACH_HOME}/planes/${plan.id}`} {...planCard(plan)}>
              <PlanFace plan={plan} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
