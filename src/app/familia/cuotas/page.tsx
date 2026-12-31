import { FamilyFees } from "@/components/club/family/FamilyFees";
import { FamilyShell } from "@/components/club/family/FamilyShell";
import type { FamilyAutomaticPaymentCards } from "@/components/family-portal/FamilyAutomaticPaymentCard";
import { FamilyFeesView } from "@/components/family-portal/FamilyFeesView";
import { FamilyPortalShell } from "@/components/family-portal/FamilyPortalShell";
import { ownerUi } from "@/components/owner-dashboard/owner-ui";
import { PageHeader } from "@/components/ui/page-header";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { logger } from "@/lib/logger";
import {
  isFamilyAutomaticCollectionFlagEnabled,
  isFamilyAutomaticSepaCollectionFlagEnabled,
  isFamilyCollectionReceiptsFlagEnabled,
} from "@/modules/family-collection/application/config";
import {
  isProductionDatabase,
  resolveConnectEnvironment,
} from "@/modules/family-payment-methods/application/config";
import { getFeeOwners } from "@/modules/family-portal/application/family-home";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import {
  getFamilyFees,
  type FamilyAcademyFees,
} from "@/modules/family-portal/application/family-portal-reads";
import { getFamilyDiscounts } from "@/modules/sister-discount/application/family-sister-discount";
import { getFamilyInstalments } from "@/modules/season-fees/application/family-instalments";
import {
  FAMILY_AUTOMATIC_COLLECTION_CLOSED,
  type FamilyAutomaticCollectionModes,
  type FamilyAutomaticFeeStatuses,
} from "@/modules/family-portal/domain/family-portal-presentation";

import { requireFamilyUser } from "../_lib/family-user";

export const dynamic = "force-dynamic";

type CollectionReads = typeof import("@/modules/family-collection/application/family-collection-reads");

/**
 * Pago automático (cobro automático, Fase 2): una tarjeta por cada familia que
 * esta cuenta paga en cada academia con cuotas visibles. Decide el servicio:
 * con la bandera apagada solo devuelve un método ya guardado (para poder
 * dejar de pagar automáticamente) y, fuera de la clave de test, contra la
 * base de producción o sin almacenamiento, «no disponible» sin leer datos.
 * Lo no disponible no se pinta. Si una lectura falla, esa tarjeta no se
 * muestra y el resto de la página sigue igual; en el registro no va ningún
 * dato de la familia.
 */
async function loadAutomaticPayments(
  userId: string,
  academies: FamilyAcademyFees[]
): Promise<FamilyAutomaticPaymentCards> {
  const cards: FamilyAutomaticPaymentCards = {};
  if (academies.length === 0) return cards;
  // Los dos cerrojos se leen del entorno, sin base: en Live o contra
  // producción no se resuelve ni el acceso. El servicio los repite.
  if (resolveConnectEnvironment() !== "test" || isProductionDatabase()) return cards;
  try {
    const [{ getFamilyPaymentMethodState }, access] = await Promise.all([
      import("@/modules/family-payment-methods/application/family-payment-methods-service"),
      resolveFamilyPortalAccess({ userId }),
    ]);
    const visible = new Set(academies.map((academy) => academy.organizationId));
    for (const academy of access.academies) {
      if (!visible.has(academy.organizationId)) continue;
      for (const familyId of academy.feeFamilyIds) {
        try {
          const state = await getFamilyPaymentMethodState({
            userId,
            organizationId: academy.organizationId,
            familyId,
          });
          if (state.kind === "unavailable") continue;
          (cards[academy.organizationId] ??= []).push({ familyId, state });
        } catch (error) {
          logger.warn("family_portal.automatic_payment_state_failed", {
            errorName: error instanceof Error ? error.name : "unknown",
          });
        }
      }
    }
  } catch (error) {
    logger.warn("family_portal.automatic_payment_state_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
  }
  return cards;
}

/**
 * Cobro automático de cuotas (Fase 3): el estado del cobro de cada cuota que
 * se cobra sola. Fuera de la clave de test o contra la base de producción no
 * se carga ni el módulo (se lee del entorno, sin base). Con la bandera
 * apagada sí se lee: una cuota con un cobro ya en marcha debe seguir viéndose
 * como «Cobro en curso» (la lectura solo devuelve esas). Sin las tablas de la
 * Fase 3 la lectura devuelve nada. Si falla, las cuotas se ven como siempre y
 * en el registro solo va el tipo de error.
 */
async function loadAutomaticCollection(
  userId: string,
  academies: FamilyAcademyFees[],
  loadReads: () => Promise<CollectionReads>
): Promise<FamilyAutomaticFeeStatuses> {
  const invoiceIds = academies.flatMap((academy) => academy.fees.map((fee) => fee.invoiceId));
  if (invoiceIds.length === 0) return {};
  if (resolveConnectEnvironment() !== "test" || isProductionDatabase()) return {};
  try {
    const { getFamilyAutomaticFeeStatuses } = await loadReads();
    return await getFamilyAutomaticFeeStatuses({ userId, invoiceIds });
  } catch (error) {
    logger.warn("family_portal.automatic_collection_state_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return {};
  }
}

/**
 * Cobro automático de cuotas (Fase 3) para la tarjeta «Pago automático»: si
 * está abierto y qué familias tienen sus cuotas en automático, para que la
 * tarjeta no diga «Todavía no se cobrará nada» cuando sí se cobra, ni «Pagas
 * automáticamente» cuando no. Con la bandera apagada, fuera de la clave de
 * test o contra la base de producción, cerrado sin cargar el módulo (se lee
 * del entorno, sin base). Si la lectura falla, abierto pero sin ninguna
 * familia en automático: la tarjeta no promete ni niega el cobro, y en el
 * registro solo va el tipo de error.
 */
async function loadAutomaticCollectionModes(
  userId: string,
  academies: FamilyAcademyFees[],
  loadReads: () => Promise<CollectionReads>
): Promise<FamilyAutomaticCollectionModes> {
  if (academies.length === 0) return FAMILY_AUTOMATIC_COLLECTION_CLOSED;
  if (!isFamilyAutomaticCollectionFlagEnabled()) return FAMILY_AUTOMATIC_COLLECTION_CLOSED;
  if (resolveConnectEnvironment() !== "test" || isProductionDatabase()) return FAMILY_AUTOMATIC_COLLECTION_CLOSED;
  try {
    const { getFamilyAutomaticCollectionModes } = await loadReads();
    return await getFamilyAutomaticCollectionModes({ userId });
  } catch (error) {
    logger.warn("family_portal.automatic_collection_modes_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return { open: true, automaticFamilies: {} };
  }
}

/**
 * Fase 4 (Tarea 9): enlaces «Ver justificante» de las cuotas cobradas que paga
 * esta cuenta. Con la bandera de justificantes apagada, ninguno y sin cargar
 * el módulo (se lee del entorno). Si la lectura falla, sin enlaces y en el
 * registro solo el tipo de error.
 */
async function loadReceiptLinks(userId: string, academies: FamilyAcademyFees[]): Promise<Record<string, string>> {
  if (!isFamilyCollectionReceiptsFlagEnabled()) return {};
  const invoiceIds = academies.flatMap((academy) => academy.fees.map((fee) => fee.invoiceId));
  if (invoiceIds.length === 0) return {};
  if (resolveConnectEnvironment() !== "test" || isProductionDatabase()) return {};
  try {
    const { getFamilyReceiptLinks } = await import("@/modules/family-collection/application/family-receipt-reads");
    return await getFamilyReceiptLinks({ userId, invoiceIds });
  } catch (error) {
    logger.warn("family_portal.receipt_links_failed", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return {};
  }
}

export default async function FamilyFeesPage() {
  const user = await requireFamilyUser("/familia/cuotas");
  const academies = await getFamilyFees({ userId: user.id });
  // Una sola importación del módulo de la Fase 3 para las dos lecturas que
  // van en paralelo (y solo si alguna llega a necesitarlo).
  let collectionReads: Promise<CollectionReads> | null = null;
  const loadReads = () =>
    (collectionReads ??= import("@/modules/family-collection/application/family-collection-reads"));
  const [automaticPayments, automaticCollection, automaticCollectionModes, receiptLinks] = await Promise.all([
    loadAutomaticPayments(user.id, academies),
    loadAutomaticCollection(user.id, academies, loadReads),
    loadAutomaticCollectionModes(user.id, academies, loadReads),
    loadReceiptLinks(user.id, academies),
  ]);

  if (isNewUiEnabled()) {
    // Without the names, or without what is to come, the fees are still right.
    const [owners, coming, discounts] = await Promise.all([
      resolveFamilyPortalAccess({ userId: user.id })
        .then((access) => getFeeOwners({ userId: user.id, access, fees: academies }))
        .catch((error: unknown) => {
          logger.error("family_portal.fee_owners_failed", error);
          return {};
        }),
      getFamilyInstalments({ userId: user.id }).catch((error: unknown) => {
        logger.error("family_portal.instalments_failed", error);
        return {};
      }),
      getFamilyDiscounts({ userId: user.id }).catch((error: unknown) => {
        logger.error("family_portal.discounts_failed", error);
        return {};
      }),
    ]);
    return (
      <FamilyShell
        active="fees"
        title={academies.length === 1 ? academies[0]!.organizationName : null}
        email={user.email}
      >
        <FamilyFees
          academies={academies}
          owners={owners}
          automaticPayments={automaticPayments}
          automaticCollection={automaticCollection}
          automaticCollectionModes={automaticCollectionModes}
          sepaCollectsAutomatically={isFamilyAutomaticSepaCollectionFlagEnabled()}
          receiptLinks={receiptLinks}
          coming={coming}
          discounts={discounts}
          now={new Date()}
        />
      </FamilyShell>
    );
  }

  return (
    <FamilyPortalShell active="fees">
      <PageHeader
        title="Cuotas"
        description="Estado de las cuotas emitidas por tu academia."
        className={ownerUi.pageHeader}
      />

      <FamilyFeesView
        academies={academies}
        automaticPayments={automaticPayments}
        automaticCollection={automaticCollection}
        automaticCollectionModes={automaticCollectionModes}
        sepaCollectsAutomatically={isFamilyAutomaticSepaCollectionFlagEnabled()}
        receiptLinks={receiptLinks}
      />
    </FamilyPortalShell>
  );
}
