import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { OwnerSaasBillingManager } from "@/components/owner-dashboard/OwnerSaasBillingManager";
import { OwnerClubClosure } from "@/components/owner-dashboard/OwnerClubClosure";
import { OwnerAcademyDataExport } from "@/components/owner-dashboard/OwnerAcademyDataExport";
import { OwnerWorkspacePageShell } from "@/components/owner-dashboard/OwnerWorkspacePageShell";
import { db } from "@/db";
import { organizationMembers, organizations } from "@/db/zaltyko-schema";
import { createClient } from "@/lib/supabase/server";
import { resolveAdministrativeMarket } from "@/modules/organizations/domain/administrative-market-capabilities";
import { commercialMarketCheckoutNotice } from "@/modules/organizations/domain/commercial-market-capabilities";
import { getSaasStripeConfig } from "@/modules/saas-billing/application/saas-billing-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plan y facturación | Zaltyko",
  description: "Consulta y gestiona el plan SaaS de tu academia.",
  robots: { index: false, follow: false },
};

const querySchema = z.object({ organizationId: z.string().uuid().optional() });

export default async function OwnerSaasBillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const query = querySchema.safeParse({
    organizationId:
      typeof raw.organizationId === "string" ? raw.organizationId : undefined,
  });
  if (!query.success) notFound();

  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const next = `/owner/subscription${query.data.organizationId ? `?organizationId=${query.data.organizationId}` : ""}`;
    redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  }

  // This lookup builds the page shell without requiring a selected location.
  // The SaaS API independently verifies the Owner scope for every operation.
  const membershipConditions = [
    eq(organizationMembers.userId, user.id),
    eq(organizationMembers.status, "active"),
    eq(organizationMembers.role, "owner"),
  ];
  if (query.data.organizationId) {
    membershipConditions.push(
      eq(organizationMembers.organizationId, query.data.organizationId)
    );
  }

  const memberships = await db
    .select({
      organizationId: organizationMembers.organizationId,
      organizationName: organizations.name,
      countryCode: organizations.countryCode,
      role: organizationMembers.role,
      locationScopeMode: organizationMembers.locationScopeMode,
    })
    .from(organizationMembers)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationMembers.organizationId)
    )
    .where(and(...membershipConditions))
    .orderBy(asc(organizations.name))
    .limit(100);

  const organization = memberships[0];
  if (!organization) notFound();

  // Solo explica el estado: la API vuelve a comprobar el mercado en cada
  // operación. En el entorno de pruebas de Stripe la contratación sigue
  // abierta para todos los países y no se muestra el aviso.
  const marketNotice =
    getSaasStripeConfig()?.environment === "test"
      ? null
      : commercialMarketCheckoutNotice(
          organization.countryCode,
          resolveAdministrativeMarket(organization.countryCode)?.label ??
            organization.countryCode
        );

  return (
    <OwnerWorkspacePageShell
      member={{
        role: organization.role,
        locationScopeMode: organization.locationScopeMode,
      }}
      organizationId={organization.organizationId}
      organizationName={organization.organizationName}
      locationId={null}
    >
      <OwnerSaasBillingManager
        organizationId={organization.organizationId}
        organizationName={organization.organizationName}
        marketNotice={marketNotice}
        taxTerritoryRequired={organization.countryCode === "ES"}
      />
      {organization.role === "owner" &&
      organization.locationScopeMode === "all" ? (
        <div className="mx-auto max-w-6xl px-5 lg:px-10">
          <div className="mx-auto max-w-5xl">
            <OwnerAcademyDataExport organizationId={organization.organizationId} />
            <OwnerClubClosure key={organization.organizationId} organizationId={organization.organizationId} />
          </div>
        </div>
      ) : null}
    </OwnerWorkspacePageShell>
  );
}
