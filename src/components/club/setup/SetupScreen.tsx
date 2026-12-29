import Link from "next/link";
import { redirect } from "next/navigation";

import {
  canSetTimetable,
  getSetupGroups,
  getSetupResult,
  type SetupStep,
} from "@/modules/owner-dashboard/application/club-setup";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { hasFirstClubsPlace } from "@/modules/saas-billing/application/first-clubs";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { many } from "./list";
import { ListStep, SetupFrame, WeekStep } from "./SetupLazy";

const weekday = (isoDate: string) =>
  new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", timeZone: "UTC" })
    .format(new Date(`${isoDate}T12:00:00Z`))
    .replace(",", "");

/** The steps after the club exists. Server-only: `scope` is the one the page already checked. */
export async function SetupScreen({ scope, step, userId }: { scope: OwnerScope; step: SetupStep; userId: string }) {
  const organizationId = scope.organization.id;
  const query = new URLSearchParams({ organizationId });
  if (step === "listo") {
    const { gymnasts, groups, without, first } = await getSetupResult(scope);
    // Only what is true: a group without days has no timetable, and nor has a club without its switch.
    const waiting = canSetTimetable() ? without : [];
    return (
      <SetupFrame step={3} title={`${scope.organization.name} ya está en Zaltyko`} look={first?.look ?? undefined}>
        <p className="text-lg leading-snug">
          {many(gymnasts, "gimnasta", "gimnastas")} en {many(groups, "grupo", "grupos")}.{" "}
          {first
            ? `La primera lista es la de ${first.groupName}, ${first.today ? "hoy" : `el ${weekday(first.day)}`} a las ${first.hour}.`
            : "La primera lista llegará con el horario."}
        </p>
        {waiting.length ? (
          <p className="mt-2 text-lg leading-snug">
            Falta el horario de {joinNames(waiting)}.{" "}
            <Link href={`/owner/setup?${query}&paso=horario`} className="font-semibold underline underline-offset-4">
              Ponerlo ahora
            </Link>
          </p>
        ) : null}
        <ClubButton asChild className="mt-6">
          <Link href={`/owner?${query}`}>Entrar en mi club</Link>
        </ClubButton>
        <p className="mt-6 text-club-soft">
          Las cuotas, las familias y el equipo pueden esperar. Los tienes en Cobros y en Club.
        </p>
      </SetupFrame>
    );
  }

  const { groups, programs, sites, canDress } = await getSetupGroups(scope);
  if (step === "horario") {
    if (!groups.length) redirect(`/owner/setup?${query}&paso=lista`);
    if (!canSetTimetable()) redirect(`/owner/setup?${query}&paso=listo`);
    return <WeekStep organizationId={organizationId} groups={groups} />;
  }
  if (!sites.length || !programs.length) redirect(`/owner?${query}`);
  return (
    <ListStep
      organizationId={organizationId}
      clubName={scope.organization.name}
      sites={sites}
      programs={programs}
      hasGroups={groups.length > 0}
      already={groups.reduce((sum, { memberCount }) => sum + memberCount, 0)}
      canDress={canDress}
      firstClub={scope.member.role === "owner" && (await hasFirstClubsPlace({ organizationId, userId }))}
    />
  );
}
