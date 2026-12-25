import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  academies,
  authUsers,
  memberships,
  profileRoleEnum,
  profiles,
} from "@/db/schema";
import { createClient } from "@/lib/supabase/server";
import { UnlinkMembershipButton } from "@/components/admin/UnlinkMembershipButton";
import { PageHeader } from "@/components/ui/page-header";
import { StatsCard } from "@/components/ui/stats-card";
import { ShieldCheck, UserCog, Users as UsersIcon } from "lucide-react";

interface UsersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function UsersAdminPage({ searchParams }: UsersPageProps) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const supabase = await createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, user.id))
    .limit(1);

  if (!profile) {
    redirect("/dashboard");
  }

  const isSuperAdmin = profile.role === "super_admin";
  const isAdmin = isSuperAdmin || profile.role === "admin" || profile.role === "owner";

  if (!isAdmin) {
    redirect("/dashboard");
  }

  const roleFilterParam = typeof params.role === "string" ? params.role : undefined;
  const queryParam = typeof params.q === "string" ? params.q : undefined;
  const tenantParam = typeof params.tenant === "string" ? params.tenant : undefined;

  const effectiveTenantId = isSuperAdmin
    ? tenantParam ?? profile.tenantId ?? null
    : profile.tenantId;

  const hasTenant = Boolean(effectiveTenantId);

  const filters = [];
  const validRoles = ["super_admin", "admin", "owner", "coach", "athlete", "parent", "provider"] as const;

  if (hasTenant && effectiveTenantId) {
    filters.push(eq(profiles.tenantId, effectiveTenantId) as any);
  }

  if (roleFilterParam && validRoles.includes(roleFilterParam as typeof validRoles[number])) {
    filters.push(eq(profiles.role, roleFilterParam as typeof validRoles[number]));
  }

  if (queryParam) {
    const pattern = `%${queryParam}%`;
    filters.push(
      or(
        ilike(authUsers.email, pattern),
        ilike(profiles.name, pattern)
      )
    );
  }

  const whereClause =
    filters.length === 0 ? undefined : and(...filters);

  const academyCount = sql<number>`count(distinct ${memberships.academyId})`.as("academyCount");

  const usersList = hasTenant
    ? await db
        .select({
          id: profiles.id,
          name: profiles.name,
          role: profiles.role,
          email: authUsers.email,
          createdAt: profiles.createdAt,
          academyCount,
        })
        .from(profiles)
        .leftJoin(authUsers, eq(authUsers.id, profiles.userId))
        .leftJoin(memberships, eq(memberships.userId, profiles.userId))
        .where(whereClause)
        .groupBy(
          profiles.id,
          profiles.name,
          profiles.role,
          profiles.createdAt,
          authUsers.email
        )
        .orderBy(asc(authUsers.email))
        .limit(200)
    : [];

  const listedMemberships = hasTenant
    ? await db
        .select({
          id: memberships.id,
          profileId: profiles.id,
          academyName: academies.name,
          role: memberships.role,
        })
        .from(memberships)
        .innerJoin(profiles, eq(profiles.userId, memberships.userId))
        .innerJoin(academies, eq(academies.id, memberships.academyId))
        .where(eq(profiles.tenantId, effectiveTenantId!))
        .orderBy(asc(academies.name))
        .limit(5000)
    : [];

  const membershipsByProfileId = listedMemberships.reduce((acc, membership) => {
    if (!acc[membership.profileId]) {
      acc[membership.profileId] = [];
    }
    acc[membership.profileId].push(membership);
    return acc;
  }, {} as Record<string, typeof listedMemberships>);

  // Stats
  const roleStats = usersList.reduce((acc, user) => {
    const role = user.role ?? "unknown";
    acc[role] = (acc[role] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Equipo" },
        ]}
        title="Equipo"
        description="Quién tiene cuenta en tu academia y con qué rol."
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <StatsCard
          title="Total usuarios"
          value={usersList.length}
          icon={<UsersIcon className="h-6 w-6" strokeWidth={1.5} />}
          variant="default"
        />
        <StatsCard
          title="Propietarios y admins"
          value={(roleStats.owner || 0) + (roleStats.admin || 0)}
          icon={<ShieldCheck className="h-6 w-6" strokeWidth={1.5} />}
          variant="success"
        />
        <StatsCard
          title="Entrenadores"
          value={roleStats.coach || 0}
          icon={<UserCog className="h-6 w-6" strokeWidth={1.5} />}
          variant="info"
        />
      </div>

      <section className="rounded-lg border bg-card p-5 shadow-sm">
        <form className="flex flex-wrap gap-3" method="get">
          <input
            type="search"
            name="q"
            placeholder="Buscar por nombre o correo"
            defaultValue={queryParam ?? ""}
            key={queryParam}
            className="min-w-[220px] rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <select
            name="role"
            defaultValue={roleFilterParam ?? ""}
            key={roleFilterParam}
            className="min-w-[180px] rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Todos los roles</option>
            {validRoles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
          {isSuperAdmin && (
            <input
              type="text"
              name="tenant"
              placeholder="Tenant ID"
              defaultValue={tenantParam ?? ""}
              className="min-w-[240px] rounded-md border border-border bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          )}
          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow hover:bg-primary/90"
          >
            Aplicar filtros
          </button>
        </form>
      </section>

      {isSuperAdmin && !hasTenant && (
        <div className="rounded-md border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          Selecciona un tenant en el filtro para ver sus usuarios.
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-x-auto rounded-lg border bg-card shadow">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/60">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Correo</th>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Rol</th>
                <th className="px-4 py-3 font-medium text-right">Academias</th>
                <th className="px-4 py-3 font-medium">Vinculos</th>
                <th className="px-4 py-3 font-medium">Creado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-background text-foreground">
              {usersList.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                    {hasTenant
                      ? "No hay usuarios que coincidan con los filtros."
                      : "Selecciona un tenant para empezar."}
                  </td>
                </tr>
              )}
              {usersList.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">{row.email ?? "—"}</td>
                  <td className="px-4 py-3">{row.name ?? "Pendiente"}</td>
                  <td className="px-4 py-3 capitalize">{row.role.replace("_", " ")}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {Number(row.academyCount ?? 0)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-2">
                      {(membershipsByProfileId[row.id] ?? []).length === 0 ? (
                        <span className="text-xs text-muted-foreground">Sin vinculos</span>
                      ) : (
                        (membershipsByProfileId[row.id] ?? []).map((membership) => (
                          <div
                            key={membership.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2 py-1"
                          >
                            <span className="text-xs text-muted-foreground">
                              {membership.academyName ?? "Academia"} · {membership.role}
                            </span>
                            {row.id !== profile.id && (
                              <UnlinkMembershipButton membershipId={membership.id} label="Quitar" />
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {row.createdAt ? row.createdAt.toLocaleDateString("es-ES") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="self-start rounded-lg border bg-card p-4 text-sm shadow">
          <h2 className="text-lg font-semibold">Dar acceso a alguien</h2>
          <p className="mt-1 text-muted-foreground">
            Ahora se invita desde el panel del club.
          </p>
          <ul className="mt-3 space-y-2 font-medium">
            <li>
              <Link href="/owner/staff" className="underline underline-offset-4">
                Invitar al equipo
              </Link>
            </li>
            <li>
              <Link href="/owner/familias" className="underline underline-offset-4">
                Invitar a las familias
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
