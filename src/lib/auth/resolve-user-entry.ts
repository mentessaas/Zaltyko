import type { User } from "@supabase/supabase-js";

import {
  ensureGlobalProfile,
  isOpenRegistrationRole,
} from "@/lib/auth/ensure-global-profile";
import { resolveUserHome } from "@/lib/auth/resolve-user-home";
import { getRegistrationContinuationPath } from "@/lib/auth/registration-paths";
import { isMissingCanonicalOwnerSchema } from "@/lib/auth/canonical-owner-schema";
import { COACH_HOME, COACH_START } from "@/modules/coach-account/domain/coach-account";

/**
 * Resuelve la entrada tras autenticar sin adelantarse a una invitación.
 * Los owners sin perfil conservan el wizard de creación de academia; los
 * demás roles de registro abierto reciben su perfil global tras confirmar email.
 */
export async function resolveUserEntry(
  user: User,
  initialRoleOverride?: unknown
) {
  const requestedInitialRole = isOpenRegistrationRole(initialRoleOverride)
    ? initialRoleOverride
    : isOpenRegistrationRole(user.user_metadata?.initial_role)
      ? user.user_metadata.initial_role
      : null;
  const currentHome = await resolveUserHome({
    userId: user.id,
    email: user.email,
  });
  if (
    currentHome.destination === "blocked" ||
    currentHome.destination === "invite_acceptance" ||
    currentHome.destination === "super_admin"
  ) {
    return currentHome;
  }

  // Una relación legacy válida tiene prioridad y evita que una ausencia del
  // esquema canónico interrumpa la entrada de cuentas actuales.
  if (currentHome.destination === "academy_workspace") return currentHome;

  // Resuelve una cuenta existente desde la membresía de base de datos antes de
  // interpretar initial_role, que solo sirve para continuar altas nuevas.
  let canonicalMembership = null;
  let coachOrFamily = null;
  let managesClub = false;
  try {
    const { findCanonicalCoachOrFamilyEntry, findCanonicalOwnerEntry, managesAnyClub } =
      await import("@/modules/organizations/application/resolve-canonical-owner-entry");
    canonicalMembership = await findCanonicalOwnerEntry(user.id);
    if (!canonicalMembership) coachOrFamily = await findCanonicalCoachOrFamilyEntry(user.id);
    if (!canonicalMembership && !coachOrFamily) managesClub = await managesAnyClub(user.id);
  } catch (error) {
    if (!isMissingCanonicalOwnerSchema(error)) throw error;
  }
  if (canonicalMembership) {
    return {
      destination: "academy_workspace" as const,
      redirectUrl: `/owner?organizationId=${canonicalMembership.organizationId}`,
      reason: "canonical-owner-membership",
      profileRole:
        canonicalMembership.role === "owner"
          ? ("owner" as const)
          : ("admin" as const),
      membershipRole: null,
      activeAcademyId: null,
    };
  }
  // Before the role she registered with: an invited mother or coach signs up
  // through the same form as an owner and must not end in "create your academy".
  if (coachOrFamily) {
    return {
      ...coachOrFamily,
      destination: "academy_workspace" as const,
      membershipRole: null,
      activeAcademyId: null,
    };
  }
  // A coach with an account of her own (ADR-0036). A club always goes first, and
  // `findCoachEntry` never throws: if it cannot tell, she enters as everybody.
  const { findCoachEntry, isCoachAccountAvailable } = await import(
    "@/modules/coach-account/application/coach-account"
  );
  // Whoever is opening a club, or has one that is closed, goes on as always.
  const coach =
    initialRoleOverride === "owner" || managesClub ? ({ state: "none" } as const) : await findCoachEntry(user.id);
  if (coach.state !== "none" || (!managesClub && requestedInitialRole === "coach" && (await isCoachAccountAvailable()))) {
    return {
      destination: "global_dashboard" as const,
      redirectUrl: coach.state === "none" ? COACH_START : COACH_HOME,
      reason: coach.state === "none" ? "coach-account-start" : "coach-account",
      profileRole: "coach" as const,
      membershipRole: null,
      activeAcademyId: null,
    };
  }
  if (requestedInitialRole === "owner") {
    return {
      destination: "owner_setup" as const,
      redirectUrl: "/owner/setup",
      reason: "canonical-owner-setup",
      profileRole: null,
      membershipRole: null,
      activeAcademyId: null,
    };
  }

  if (currentHome.destination !== "owner_setup") return currentHome;

  if (
    user.user_metadata?.directory_account === true &&
    currentHome.reason === "missing-profile"
  )
    return {
      ...currentHome,
      destination: "global_dashboard" as const,
      redirectUrl: "/directorio/mis-fichas",
      reason: "directory-account",
    };
  const initialRole = requestedInitialRole;
  if (!isOpenRegistrationRole(initialRole)) {
    return currentHome;
  }

  await ensureGlobalProfile(user, initialRole);
  const resolvedHome = await resolveUserHome({
    userId: user.id,
    email: user.email,
  });

  // La creación del perfil global no equivale a haber completado la
  // activación del rol. Llevar a coach/padre/atleta a su onboarding evita que
  // un alta legítima termine por error en el wizard de propietarios.
  if (!resolvedHome.activeAcademyId) {
    return {
      ...resolvedHome,
      redirectUrl: getRegistrationContinuationPath(initialRole),
      reason: `${initialRole}-registration-setup`,
    };
  }

  return resolvedHome;
}
