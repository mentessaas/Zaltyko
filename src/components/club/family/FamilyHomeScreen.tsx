import { notFound } from "next/navigation";

import { getFamilyHome } from "@/modules/family-portal/application/family-home";
import type { FamilyPortalAccess } from "@/modules/family-portal/domain/family-portal-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { AddToPhone } from "../AddToPhone";
import { FamilyHome } from "./FamilyHome";
import { FamilyShell } from "./FamilyShell";
import { NoFamily } from "./NoFamily";

interface FamilyHomeScreenProps {
  user: { id: string; email: string | null };
  access: FamilyPortalAccess;
  /** Without it, the first one of the account. */
  athleteId?: string;
}

/** The home of the family. Server-only. */
export async function FamilyHomeScreen({ user, access, athleteId }: FamilyHomeScreenProps) {
  const chosen = athleteId ?? access.academies.find(({ athletes }) => athletes.length)?.athletes[0]!.athleteId;
  if (!chosen) {
    // Somebody who only pays: her screen is the fees.
    return (
      <FamilyShell
        active="home"
        title={access.academies.length === 1 ? access.academies[0]!.organizationName : null}
        email={user.email}
      >
        <NoFamily email={user.email} onlyPays={access.academies.length > 0} />
      </FamilyShell>
    );
  }

  const now = new Date();
  let home: Awaited<ReturnType<typeof getFamilyHome>>;
  try {
    home = await getFamilyHome({ userId: user.id, access, athleteId: chosen, now });
  } catch (error) {
    // Foreign, unknown and unlinked athletes all get the same 404.
    if (error instanceof OperationalError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  return (
    <FamilyShell active="home" title={home.overview.organizationName} email={user.email}>
      <FamilyHome home={home} now={now} />
      <AddToPhone why="Ves cuándo entrena y qué cuota queda con un toque." />
    </FamilyShell>
  );
}
