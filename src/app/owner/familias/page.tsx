import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { StageHeader } from "@/components/club/EmptyStage";
import { ClubFamilies } from "@/components/club/families/ClubFamilies";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import { OwnerFamilyNoticesPanel } from "@/components/owner-dashboard/OwnerFamilyNoticesPanel";
import {
  OwnerFamilyPaymentMethodsPanel,
  type OwnerFamilyPaymentMethod,
} from "@/components/owner-dashboard/OwnerFamilyPaymentMethodsPanel";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import {
  isFamilyAccessAvailableForPage,
  isFamilyAccessStorageInstalledForPage,
} from "@/modules/family-access/application/family-access-storage";
import { getOwnerNoticesBundle } from "@/modules/family-access/application/family-notices";
import { listOwnerFamilyAccess } from "@/modules/family-access/application/guardian-invitations";
import {
  isFamilyAutomaticCollectionFlagEnabled,
  isFamilyAutomaticSepaCollectionFlagEnabled,
} from "@/modules/family-collection/application/config";
import type { OwnerFamilyCollectionSwitches } from "@/modules/family-collection/application/family-collection-reads";
import {
  isProductionDatabase,
  resolveConnectEnvironment,
} from "@/modules/family-payment-methods/application/config";
import { getOwnerFamilyPaymentMethodsView } from "@/modules/family-payment-methods/application/family-payment-methods-service";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Familias | Zaltyko",
  description: "Quién de las familias entra a ver a su gimnasta.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.guid().optional() }).strict();

/**
 * Pago automático de las familias (cobro automático, Fase 2). Decide el
 * servicio: con autorizaciones activas el panel se muestra siempre (también
 * con la bandera apagada, para poder revocarlas); vacío solo si la academia
 * puede ofrecer el pago automático ahora. Con Stripe Live, la base de
 * producción o sin almacén no se muestra. Si la lectura falla (por ejemplo,
 * un administrador sin permiso), el panel no se muestra y la página sigue.
 * Devuelve `null` cuando no hay que pintar el panel.
 */
async function loadFamilyPaymentMethods(
  userId: string,
  organizationId: string
): Promise<OwnerFamilyPaymentMethod[] | null> {
  // Los dos cerrojos se leen del entorno, sin base. El servicio los repite.
  if (resolveConnectEnvironment() !== "test" || isProductionDatabase()) return null;
  try {
    const view = await getOwnerFamilyPaymentMethodsView({ userId, organizationId });
    return view.visible ? view.methods : null;
  } catch (error) {
    if (!(error instanceof OperationalError)) {
      // Solo ids y el tipo de error en el log, nunca el error completo.
      logger.warn("Pago automático de las familias: no se pudo leer la lista de la academia", {
        organizationId,
        errorName: error instanceof Error ? error.name : "unknown",
      });
    }
    return null;
  }
}

/**
 * Interruptor «Cobrar automáticamente» de cada familia con método activo
 * (cobro automático de cuotas, Fase 3). Con la bandera apagada, fuera de la
 * clave de test o contra la base de producción no se carga ni la lectura (se
 * lee del entorno, sin base); sin las tablas de la Fase 3 o sin permiso, la
 * lectura devuelve `null`. Si falla, el panel sigue sin interruptores y en el
 * registro solo van la academia y el tipo de error.
 */
async function loadCollectionSwitches(
  userId: string,
  organizationId: string,
  methods: OwnerFamilyPaymentMethod[]
): Promise<OwnerFamilyCollectionSwitches | null> {
  if (methods.length === 0) return null;
  if (
    !isFamilyAutomaticCollectionFlagEnabled() ||
    resolveConnectEnvironment() !== "test" ||
    isProductionDatabase()
  ) {
    return null;
  }
  try {
    const { getOwnerFamilyCollectionSwitches } = await import(
      "@/modules/family-collection/application/family-collection-reads"
    );
    return await getOwnerFamilyCollectionSwitches({
      userId,
      organizationId,
      familyIds: methods.map((method) => method.familyId),
    });
  } catch (error) {
    if (!(error instanceof OperationalError)) {
      logger.warn("Cobro automático: no se pudo leer la preferencia de las familias", {
        organizationId,
        errorName: error instanceof Error ? error.name : "unknown",
      });
    }
    return null;
  }
}

/**
 * Familias y avisos: acceso al portal por invitación y avisos de sesión.
 * Detrás de ZALTYKO_FAMILY_ACCESS_ENABLED y del candidato SQL; sin las dos
 * cosas la página no existe (404).
 */
export default async function OwnerFamiliesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Con la bandera apagada y el candidato instalado, la página solo permite
  // retirar el acceso a las cuentas ya vinculadas.
  const fullMode = await isFamilyAccessAvailableForPage();
  if (!fullMode && !(await isFamilyAccessStorageInstalledForPage())) notFound();
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/owner/familias");

  const raw = await searchParams;
  const query = querySchema.safeParse({
    organizationId: typeof raw.organizationId === "string" ? raw.organizationId : undefined,
  });
  if (!query.success) notFound();

  let scope: Awaited<ReturnType<typeof resolveOwnerScope>>;
  try {
    scope = await resolveOwnerScope({ userId: user.id, organizationId: query.data.organizationId });
  } catch (error) {
    if (error instanceof OperationalError) {
      if (error.code === "FORBIDDEN" && !query.data.organizationId) redirect("/owner/setup");
      if (["FORBIDDEN", "LOCATION_SCOPE_DENIED", "INVALID_RELATION", "NOT_FOUND"].includes(error.code)) notFound();
    }
    throw error;
  }
  const locationId = scope.selectedLocationId ?? scope.locations[0]?.id ?? null;
  if (!locationId) notFound();
  const actor = { userId: user.id, memberId: scope.member.id };
  const input = { organizationId: scope.organization.id, locationId, actor };
  const allSites = scope.member.locationScopeMode === "all";
  const inClub = new URLSearchParams({ organizationId: scope.organization.id });
  // Writing to them has a page of its own since the answers are on; until then it is done here, as before.
  const writesApart = fullMode && scope.member.role !== "coach" && isNewUiEnabled() && (await areFamilyAnswersAvailable());

  if (!fullMode && !allSites) notFound();
  // Who has only some sites came here to write.
  if (!allSites && writesApart) redirect(`/owner/avisos?${inClub}`);
  const [access, notices, paymentMethods] = await Promise.all([
    allSites ? listOwnerFamilyAccess({ ...input, removeOnly: !fullMode }) : Promise.resolve(null),
    fullMode && !writesApart ? getOwnerNoticesBundle(input) : Promise.resolve(null),
    allSites ? loadFamilyPaymentMethods(user.id, scope.organization.id) : Promise.resolve(null),
  ]);
  const collectionSwitches = paymentMethods
    ? await loadCollectionSwitches(user.id, scope.organization.id, paymentMethods)
    : null;
  const rest = (
    <>
      {paymentMethods ? (
        <OwnerFamilyPaymentMethodsPanel
          organizationId={scope.organization.id}
          methods={paymentMethods}
          sepaCollectsAutomatically={isFamilyAutomaticSepaCollectionFlagEnabled()}
          {...(collectionSwitches ? { collection: collectionSwitches } : {})}
        />
      ) : null}
      {notices ? (
        <div className="club-old mt-10">
          <OwnerFamilyNoticesPanel organizationId={scope.organization.id} bundle={notices} />
        </div>
      ) : null}
    </>
  );

  return (
    <OwnerWorkspacePageShell
      redrawn
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      {access ? (
        <ClubFamilies
          organizationId={scope.organization.id}
          locationId={locationId}
          club={scope.organization.name}
          country={access.country}
          timezone={scope.locations.find(({ id }) => id === locationId)?.timezone ?? undefined}
          guardians={access.guardians}
          truncated={access.truncated}
          removeOnly={!fullMode}
          noticesHref={writesApart ? `/owner/avisos?${inClub}` : null}
          gymnastsHref={`/owner/athletes?${inClub}`}
        >
          {rest}
        </ClubFamilies>
      ) : (
        <>
          <StageHeader of="familia" title="Escribe a las familias">
            <p className="mt-2 max-w-[44ch] text-lg leading-snug">Darles acceso es cosa de quien lleva todas las sedes del club.</p>
          </StageHeader>
          {rest}
        </>
      )}
    </OwnerWorkspacePageShell>
  );
}
