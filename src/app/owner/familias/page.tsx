import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { OwnerFamilyAccessManager } from "@/components/owner-dashboard/OwnerFamilyAccessManager";
import { OwnerFamilyNoticesPanel } from "@/components/owner-dashboard/OwnerFamilyNoticesPanel";
import {
  OwnerFamilyPaymentMethodsPanel,
  type OwnerFamilyPaymentMethod,
} from "@/components/owner-dashboard/OwnerFamilyPaymentMethodsPanel";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { ownerUi } from "@/components/owner-dashboard/owner-ui";
import { PageHeader } from "@/components/ui/page-header";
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
  title: "Familias y avisos | Zaltyko",
  description: "Da acceso al portal a las familias y avísales de cambios en las sesiones.",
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

  if (!fullMode && !allSites) notFound();
  const [access, notices, paymentMethods] = await Promise.all([
    allSites ? listOwnerFamilyAccess({ ...input, removeOnly: !fullMode }) : Promise.resolve(null),
    fullMode ? getOwnerNoticesBundle(input) : Promise.resolve(null),
    allSites ? loadFamilyPaymentMethods(user.id, scope.organization.id) : Promise.resolve(null),
  ]);
  const collectionSwitches = paymentMethods
    ? await loadCollectionSwitches(user.id, scope.organization.id, paymentMethods)
    : null;

  return (
    <OwnerWorkspacePageShell
      member={scope.member}
      organizationId={scope.organization.id}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <main className={ownerUi.page}>
        <PageHeader
          title="Familias y avisos"
          description="Invita a las familias al portal y avísales cuando cambie o se cancele una sesión. Sin grupo de WhatsApp: cada familia ve solo lo de sus gimnastas."
          className={ownerUi.pageHeader}
        />
        <div className="space-y-8">
          {!fullMode ? (
            <p className={ownerUi.noticeWarning}>
              Las invitaciones y los avisos están desactivados. Desde aquí solo puedes retirar el acceso al portal a las familias que ya lo tienen.
            </p>
          ) : null}
          {access ? (
            <OwnerFamilyAccessManager
              organizationId={scope.organization.id}
              locationId={locationId}
              guardians={access.guardians}
              truncated={access.truncated}
              removeOnly={!fullMode}
            />
          ) : (
            <p className={ownerUi.noticeInfo}>
              El acceso de las familias al portal lo gestiona quien tiene acceso a todas las sedes de la academia.
            </p>
          )}
          {paymentMethods ? (
            <OwnerFamilyPaymentMethodsPanel
              organizationId={scope.organization.id}
              methods={paymentMethods}
              sepaCollectsAutomatically={isFamilyAutomaticSepaCollectionFlagEnabled()}
              {...(collectionSwitches ? { collection: collectionSwitches } : {})}
            />
          ) : null}
          {notices ? <OwnerFamilyNoticesPanel organizationId={scope.organization.id} bundle={notices} /> : null}
        </div>
      </main>
    </OwnerWorkspacePageShell>
  );
}
