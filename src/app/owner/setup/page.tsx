import { and, eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { organizationMembers } from "@/db/zaltyko-schema";
import { OldClub, oldClubMail } from "@/components/club/setup/OldClub";
import { ClubStep } from "@/components/club/setup/SetupLazy";
import { SetupScreen } from "@/components/club/setup/SetupScreen";
import { WaitingInvitation } from "@/components/club/setup/WaitingInvitation";
import { OwnerSetupForm } from "@/components/owner-dashboard/OwnerSetupForm";
import { OwnerSignOutButton } from "@/components/owner-dashboard/OwnerSignOutButton";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { ownerUi } from "@/components/owner-dashboard/owner-ui";
import { PageHeader } from "@/components/ui/page-header";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { isMissingCanonicalOwnerSchema } from "@/lib/auth/canonical-owner-schema";
import { findLegacyAcademyMemberships } from "@/lib/auth/legacy-academy-access";
import { resolveUserHome } from "@/lib/auth/resolve-user-home";
import { getOwnerContractualConsentRequirement } from "@/modules/organizations/application/owner-signup-consent";
import { createClient } from "@/lib/supabase/server";
import { canSetUp } from "@/modules/owner-dashboard/application/club-setup";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { coachHomeHref } from "@/modules/owner-dashboard/domain/coach-access";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { waitingInvitation } from "@/modules/staff/application/waiting-invitation";

export const dynamic = "force-dynamic";

/** The steps after creating the club (docs/producto/alta-nueva.md). Anything else is the first one. */
const stepSchema = z.object({ organizationId: z.guid(), paso: z.enum(["lista", "horario", "listo"]) });

export default async function OwnerSetupPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient(await cookies());
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  const asked = stepSchema.safeParse(await searchParams);
  // A link of an email keeps its step through the sign-in.
  if ((authError || !user) && asked.success) redirect(`/auth/login?next=${encodeURIComponent(`/owner/setup?${new URLSearchParams(asked.data)}`)}`);
  if (authError || !user) redirect("/auth/login?next=/owner/setup");

  const next = isNewUiEnabled() ? asked : null;
  if (next?.success) {
    const { organizationId, paso } = next.data;
    let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
    try {
      scope = await resolveOwnerScope({ userId: user.id, organizationId });
    } catch (error) {
      if (error instanceof OperationalError) notFound();
      throw error;
    }
    if (!canSetUp(scope)) redirect(`/owner?${new URLSearchParams({ organizationId })}`);
    return <SetupScreen scope={scope} step={paso} userId={user.id} />;
  }

  const legacyMemberships = await findLegacyAcademyMemberships(user.id);
  if (legacyMemberships.length > 0) {
    const legacyHome = await resolveUserHome({
      userId: user.id,
      email: user.email,
    });
    // /app se retiró: una cuenta con academia antigua no tiene panel al que
    // volver, así que se queda aquí con el aviso (redirigir a /owner crearía un bucle).
    if (legacyHome.destination === "blocked") redirect(legacyHome.redirectUrl);
    if (isNewUiEnabled()) return <OldClub email={user.email} />;

    return (
      <OwnerWorkspacePageShell
        member={null}
        organizationId={null}
        locationId={null}
      >
        <main className="grid min-h-screen place-items-center bg-z-canvas px-5 py-12 text-z-ink">
          <section className="w-full max-w-2xl rounded-xl border border-ochre-line border-t-[3px] border-t-ochre bg-white p-7 sm:p-10">
            {/* Cabecera compartida sin antetítulo; la regla de 3 px no se repite
                dentro de la tarjeta. */}
            <PageHeader title="No crearemos otra academia" className="border-b-0 pb-0" />
            <p className="mt-4 max-w-xl leading-7 text-z-soft" role="alert">
              Esta cuenta ya tiene una relación con una academia anterior. Para
              conservar sus datos, solicita la vinculación o revisión de esa
              academia antes de continuar.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={oldClubMail(user.email)} className={ownerUi.primaryButton}>
                Escribir a hola@zaltyko.com
              </a>
              <OwnerSignOutButton className={ownerUi.secondaryButton} />
            </div>
          </section>
        </main>
      </OwnerWorkspacePageShell>
    );
  }

  let existing: { organizationId: string } | undefined;
  let coachSeat: { organizationId: string } | undefined;
  try {
    [existing] = await db
      .select({ organizationId: organizationMembers.organizationId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.userId, user.id),
          eq(organizationMembers.status, "active"),
          inArray(organizationMembers.role, ["owner", "admin", "manager"])
        )
      )
      .limit(1);
    // P1 #8: a coach seat must never be offered the "create academy" form;
    // it lands on its only surface (Hoy + Pasar lista) instead.
    if (!existing) {
      [coachSeat] = await db
        .select({ organizationId: organizationMembers.organizationId })
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.userId, user.id),
            eq(organizationMembers.status, "active"),
            eq(organizationMembers.role, "coach")
          )
        )
        .limit(1);
    }
  } catch (error) {
    if (!isMissingCanonicalOwnerSchema(error)) throw error;
  }
  if (existing) redirect(`/owner?organizationId=${existing.organizationId}`);
  if (coachSeat) redirect(coachHomeHref({ organizationId: coachSeat.organizationId }));

  // Invited to a team or to see her daughter: she did not come to set up a club.
  if (isNewUiEnabled() && user.email && user.email_confirmed_at && (await searchParams)?.nuevo !== "1") {
    // Only a help: without it she sees the first step, as before.
    const waiting = await waitingInvitation(user.email).catch(() => null);
    if (waiting) return <WaitingInvitation {...waiting} />;
  }

  let contractualConsent: {
    policyVersion: string;
    requiresAcceptance: boolean;
  } | null = null;
  try {
    contractualConsent = await getOwnerContractualConsentRequirement(user);
  } catch {
    // The form receives no consent DTO and fails closed if policy/store lookup
    // cannot be confirmed. It must never assume acceptance by default.
    contractualConsent = null;
  }

  if (isNewUiEnabled()) return <ClubStep consent={contractualConsent} ownerUserId={user.id} />;

  return (
    <OwnerWorkspacePageShell
      member={null}
      organizationId={null}
      locationId={null}
    >
      <main className="grid min-h-screen place-items-center bg-z-canvas px-5 py-12 text-z-ink">
        <section className="w-full max-w-2xl rounded-xl border border-z-line bg-white p-7 sm:p-10">
          {/* La regla de 3 px que abre el formulario cierra la cabecera. */}
          <PageHeader
            title="Crea tu academia"
            description="Indica el nombre, la sede y las actividades. Después podrás añadir gimnastas, clases y cuotas."
            className="border-b-0 pb-0"
          />
          <OwnerSetupForm contractualConsent={contractualConsent} ownerUserId={user.id} />
        </section>
      </main>
    </OwnerWorkspacePageShell>
  );
}
