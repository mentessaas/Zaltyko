"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, UserCog, Users, Loader2 } from "lucide-react";

import type { SuperAdminUserRow } from "@/lib/superAdminService";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SuperAdminCreateUserDialog } from "./SuperAdminCreateUserDialog";
import { logger } from "@/lib/logger";
import { formatSuperAdminDate } from "@/lib/super-admin-date";
import { getProductPlanPublicName } from "@/lib/plans/catalog";

const ROLE_OPTIONS = ["owner", "admin", "coach", "athlete", "parent", "super_admin"] as const;

type SuperAdminUsersFilters = {
  role?: (typeof ROLE_OPTIONS)[number];
  status?: "active" | "suspended";
  search?: string;
};

interface SuperAdminUsersTableProps {
  initialItems: SuperAdminUserRow[];
}

function formatRole(role: string | null) {
  if (!role) return "Sin rol";
  switch (role) {
    case "owner":
      return "Dueño";
    case "admin":
      return "Administrador";
    case "coach":
      return "Entrenador";
    case "athlete":
      return "Atleta";
    case "parent":
      return "Tutor";
    case "super_admin":
      return "Super admin";
    default:
      return role;
  }
}


export function SuperAdminUsersTable({ initialItems }: SuperAdminUsersTableProps) {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<SuperAdminUserRow[]>(initialItems);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [filters, setFilters] = useState<SuperAdminUsersFilters>({});
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    profileId: string;
    body: Record<string, unknown>;
    userData: SuperAdminUserRow;
  } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
    });
  }, [supabase]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    items.forEach((item) => {
      const roleKey = item.role ?? "unknown";
      counts[roleKey] = (counts[roleKey] ?? 0) + 1;
    });
    return counts;
  }, [items]);

  const fetchUsers = useCallback(async (activeFilters: SuperAdminUsersFilters) => {
    if (!userId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeFilters.role) params.set("role", activeFilters.role);
      if (activeFilters.status) params.set("status", activeFilters.status);
      if (activeFilters.search) params.set("q", activeFilters.search);

      const response = await fetch(`/api/super-admin/users?${params.toString()}`, {
        headers: {},
        cache: "no-store",
      });
      if (!response.ok) {
        logger.error("Fetch users failed", await response.text());
        return;
      }
      const { data: payload } = await response.json();
      setItems(payload.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const handleFilterChange = useCallback(async (partial: Partial<SuperAdminUsersFilters>) => {
    const next = { ...filters, ...partial };
    setFilters(next);
    await fetchUsers(next);
  }, [filters, fetchUsers]);

  const handleSyncAthletes = useCallback(async () => {
    if (!userId || syncing) return;
    setSyncing(true);
    try {
      const response = await fetch("/api/super-admin/athletes/sync-users", {
        method: "POST",
        headers: {},
      });
      const data = await response.json();
      if (data.ok) {
        toast.pushToast({
          title: data.message || "Atletas sincronizados correctamente",
          variant: "success",
        });
        await fetchUsers(filters);
      } else {
        toast.pushToast({
          title: data.message || "Error al sincronizar atletas",
          variant: "error",
        });
      }
    } catch (error: any) {
      logger.error("Error sincronizando atletas:", error);
      toast.pushToast({
        title: "Error al sincronizar atletas",
        variant: "error",
      });
    } finally {
      setSyncing(false);
    }
  }, [userId, syncing, fetchUsers, filters, toast]);

  const executeMutation = useCallback(async (profileId: string, body: Record<string, unknown>, optimisticUpdate = true) => {
    if (!userId) return;
    
    // Optimistic update: actualizar UI inmediatamente
    if (optimisticUpdate) {
      setItems((prevItems) =>
        prevItems.map((item) => {
          if (item.id === profileId) {
            return {
              ...item,
              ...(body.role && typeof body.role === 'string' ? { role: body.role } : {}),
              ...(body.isSuspended !== undefined && typeof body.isSuspended === 'boolean' ? { isSuspended: body.isSuspended } : {}),
            };
          }
          return item;
        })
      );
    }
    
    setMutatingUserId(profileId);
    try {
      const response = await fetch(`/api/super-admin/users/${profileId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      
      if (!response.ok) {
        // Revertir optimistic update en caso de error
        if (optimisticUpdate) {
          await fetchUsers(filters);
        }
        const error = await response.json().catch(() => ({}));
        toast.pushToast({
          title: "Error al actualizar usuario",
          description: error.message || "No se pudo completar la operación",
          variant: "error",
        });
        return;
      }
      
      toast.pushToast({
        title: body.isSuspended !== undefined 
          ? (body.isSuspended ? "Usuario suspendido" : "Usuario reactivado")
          : "Usuario actualizado",
        description: "Los cambios se han aplicado correctamente",
        variant: "success",
      });
      
      // Refrescar datos para asegurar sincronización
      await fetchUsers(filters);
    } catch (error: any) {
      // Revertir optimistic update en caso de error
      if (optimisticUpdate) {
        await fetchUsers(filters);
      }
      logger.error("Update user failed", error);
      toast.pushToast({
        title: "Error al actualizar usuario",
        description: error.message || "Ocurrió un error inesperado",
        variant: "error",
      });
    } finally {
      setMutatingUserId(null);
    }
  }, [userId, fetchUsers, filters, toast]);

  const mutateUser = useCallback(async (profileId: string, body: Record<string, unknown>, userData?: SuperAdminUserRow) => {
    if (!userId) return;
    
    // Cambios de rol y estado bloquean acceso/permisos, siempre requieren confirmación.
    if ((body.isSuspended !== undefined || body.role !== undefined) && userData) {
      setPendingAction({ profileId, body, userData });
      setConfirmDialogOpen(true);
      return;
    }
    
    await executeMutation(profileId, body);
  }, [userId, executeMutation]);

  const deleteUser = useCallback(async (profileId: string, reason: string) => {
    const res = await fetch(`/api/super-admin/users/${profileId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ reason }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.pushToast({ title: "No se pudo eliminar", description: payload?.message ?? "Error", variant: "error" });
      return;
    }
    toast.pushToast({ title: "Usuario eliminado", variant: "success" });
    router.refresh();
  }, [router, toast]);

  const handleConfirmAction = useCallback(async (reason?: string) => {
    if (pendingAction) {
      if (pendingAction.body.delete === true) {
        await deleteUser(pendingAction.profileId, reason ?? "");
      } else {
        await executeMutation(pendingAction.profileId, { ...pendingAction.body, reason });
      }
      setPendingAction(null);
      setConfirmDialogOpen(false);
    }
  }, [pendingAction, executeMutation, deleteUser]);

  return (
    <div className="w-full space-y-6">
      <div className="flex w-full flex-col gap-4 rounded-xl border border-white/10 bg-white/5 p-4 font-sans text-sm text-white/90 shadow-md sm:rounded-2xl sm:p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="font-display text-xs uppercase tracking-wide text-zaltyko-accent-light">Usuarios</p>
          <h1 className="font-display text-lg font-semibold text-white sm:text-xl">Control de roles y estados</h1>
          <p className="break-words text-xs text-white/70 sm:text-sm">
            {items.length} usuarios listados ·{" "}
            {Object.entries(roleCounts)
              .map(([role, count]) => `${formatRole(role)}: ${count}`)
              .join(" · ")}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <SuperAdminCreateUserDialog />
          <Button
            variant="outline"
            size="sm"
            className="border-zaltyko-primary/60 bg-zaltyko-primary/20 text-mat-lane hover:border-zaltyko-primary-light hover:bg-zaltyko-primary/30 hover:text-white"
            onClick={handleSyncAthletes}
            disabled={syncing || loading}
          >
            {syncing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Sincronizando...
              </>
            ) : (
              <>
                <Users className="mr-2 h-4 w-4" />
                Sincronizar atletas
              </>
            )}
          </Button>
          <select
            aria-label="Filtrar por rol"
            className="h-10 w-full rounded-lg border-2 border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white transition-all duration-200 hover:border-white/40 focus:border-white/60 focus:outline-none focus:ring-2 focus:ring-white/20 min-h-[44px] sm:min-h-[40px] sm:w-auto"
            value={filters.role ?? ""}
            onChange={(event) => {
              const roleValue = event.target.value as typeof ROLE_OPTIONS[number] | "";
              handleFilterChange({ role: roleValue || undefined });
            }}
          >
            <option value="">Rol (todos)</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {formatRole(role)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por estado"
            className="h-10 w-full rounded-lg border-2 border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white transition-all duration-200 hover:border-white/40 focus:border-white/60 focus:outline-none focus:ring-2 focus:ring-white/20 min-h-[44px] sm:min-h-[40px] sm:w-auto"
            value={filters.status ?? ""}
            onChange={(event) =>
              handleFilterChange({
                status: (event.target.value as "active" | "suspended" | "") || undefined,
              })
            }
          >
            <option value="">Estado</option>
            <option value="active">Activos</option>
            <option value="suspended">Suspendidos</option>
          </select>
          <input
            type="search"
            placeholder="Buscar por nombre o correo"
            className="h-10 w-full rounded-lg border-2 border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/50 transition-all duration-200 focus:border-white/60 focus:outline-none focus:ring-2 focus:ring-white/20 min-h-[44px] sm:min-h-[40px] sm:max-w-xs"
            onBlur={(event) => handleFilterChange({ search: event.target.value || undefined })}
          />
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/10 text-white hover:border-white/40 hover:bg-white/20"
            onClick={() => handleFilterChange({ role: undefined, status: undefined, search: undefined })}
            disabled={loading}
          >
            Restablecer
          </Button>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-white/10 bg-white/5 shadow-md sm:rounded-2xl">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[760px] table-fixed divide-y divide-white/10 text-sm">
            <thead className="bg-white/10 font-display text-xs uppercase tracking-wide text-white">
              <tr>
                <th className="w-[28%] px-3 py-3 text-left font-semibold sm:px-4">Usuario</th>
                <th className="w-[18%] px-3 py-3 text-left font-semibold sm:px-4">Rol</th>
                <th className="w-[16%] px-3 py-3 text-left font-semibold sm:px-4">Estado</th>
                <th className="hidden w-[14%] px-3 py-3 text-left font-semibold sm:table-cell sm:px-4">Plan</th>
                <th className="w-[24%] px-3 py-3 text-right font-semibold sm:px-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-white">
            {items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-white/70">
                  No se encontraron usuarios.
                </td>
              </tr>
            )}
            {items.map((user) => (
              <tr
                key={user.id}
                className="cursor-pointer transition hover:bg-white/5"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button, select")) return;
                  router.push(`/super-admin/users/${user.id}`);
                }}
              >
                <td className="min-w-0 px-4 py-4">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-semibold text-white">{user.fullName ?? "Sin nombre"}</p>
                    <p className="truncate text-xs text-white/70">{user.email ?? "Sin correo"}</p>
                    {user.role === "owner" && user.ownedAcademyCount > 0 && (
                      <p className="text-xs text-white/50">
                        Propietario de {user.ownedAcademyCount} academia
                        {user.ownedAcademyCount === 1 ? "" : "s"}
                      </p>
                    )}
                    <p className="text-xs text-white/50">
                      Registrado:{" "}
                      {formatSuperAdminDate(user.createdAt) ?? "—"}
                    </p>
                  </div>
                </td>
                <td className="px-4 py-4 align-top">
                  <select
                    aria-label={`Rol de ${user.fullName ?? "esta persona"}`}
                    className="rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-white focus:border-white/40 focus:outline-none"
                    value={user.role ?? ""}
                    onChange={(event) => {
                      const newRole = event.target.value as typeof ROLE_OPTIONS[number];
                      if (newRole === user.role || !ROLE_OPTIONS.includes(newRole)) {
                        return;
                      }
                      mutateUser(user.id, { role: newRole }, user);
                    }}
                    disabled={loading || mutatingUserId === user.id || user.role === "super_admin"}
                  >
                    <option value={user.role ?? ""}>{formatRole(user.role)}</option>
                    {ROLE_OPTIONS.filter((option) => option !== user.role).map((option) => (
                      <option key={option} value={option}>
                        {formatRole(option)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-4 align-top">
                  <span
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide",
                      user.isSuspended
                        ? "bg-zaltyko-coral/15 text-signal-light"
                        : "bg-zaltyko-primary/15 text-mat-lane",
                    )}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.8} />
                    {user.isSuspended ? "Suspendido" : "Activo"}
                  </span>
                </td>
                <td className="hidden px-4 py-4 align-top sm:table-cell">
                  {user.planCode ? (
                    <span className="inline-flex rounded-full bg-zaltyko-primary/15 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-mat-lane">
                      {getProductPlanPublicName(user.planCode)}
                    </span>
                  ) : (
                    <span className="text-xs text-white/50">Sin plan</span>
                  )}
                </td>
                <td className="px-3 py-4 text-right sm:px-4">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "border-white/20 bg-white/10 text-white hover:border-white/40 hover:bg-white/20",
                        user.isSuspended && "border-zaltyko-primary/40 text-mat-lane",
                      )}
                      onClick={() =>
                        mutateUser(user.id, {
                          isSuspended: !user.isSuspended,
                        }, user)
                      }
                      disabled={loading || mutatingUserId === user.id || user.role === "super_admin"}
                    >
                      {mutatingUserId === user.id ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.8} />
                          Procesando...
                        </>
                      ) : (
                        <>
                          <UserCog className="mr-2 h-4 w-4" strokeWidth={1.8} />
                          {user.isSuspended ? "Reactivar" : "Suspender"}
                        </>
                      )}
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAction({ profileId: user.id, body: { delete: true }, userData: user });
                        setConfirmDialogOpen(true);
                      }}
                      disabled={
                        loading ||
                        (user.role === "owner" && user.ownedAcademyCount > 0)
                      }
                      title={
                        user.role === "owner" && user.ownedAcademyCount > 0
                          ? "No se puede eliminar a un propietario con academias activas"
                          : undefined
                      }
                      className="inline-flex items-center rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      {pendingAction && (
        <ConfirmDialog
          open={confirmDialogOpen}
          onOpenChange={setConfirmDialogOpen}
          title={
            pendingAction.body.delete === true
              ? "Eliminar usuario"
              : pendingAction.body.role !== undefined
              ? "Cambiar rol de usuario"
              : pendingAction.body.isSuspended !== undefined && !pendingAction.userData.isSuspended
                ? "Suspender usuario"
                : "Reactivar usuario"
          }
          description={
            pendingAction.body.delete === true
              ? `Vas a eliminar a ${pendingAction.userData.fullName || pendingAction.userData.email}. Es irreversible. Si es dueño de una academia, esa academia también se eliminará.`
              : pendingAction.body.role !== undefined
              ? `Vas a cambiar a ${pendingAction.userData.fullName || pendingAction.userData.email} de ${formatRole(pendingAction.userData.role)} a ${formatRole(String(pendingAction.body.role))}. Esto cambia sus permisos de acceso.`
              : pendingAction.body.isSuspended !== undefined && !pendingAction.userData.isSuspended
                ? `¿Estás seguro de suspender a ${pendingAction.userData.fullName || pendingAction.userData.email}? No podrá acceder al sistema hasta que sea reactivado.`
                : `¿Estás seguro de reactivar a ${pendingAction.userData.fullName || pendingAction.userData.email}? Podrá acceder al sistema nuevamente.`
          }
          variant="destructive"
          confirmText={
            pendingAction.body.delete === true
              ? "Eliminar"
              : pendingAction.body.role !== undefined
              ? "Cambiar rol"
              : pendingAction.body.isSuspended !== undefined && !pendingAction.userData.isSuspended
                ? "Suspender"
                : "Reactivar"
          }
          onConfirm={handleConfirmAction}
          requireReason
          onCancel={() => {
            setPendingAction(null);
            setConfirmDialogOpen(false);
          }}
          loading={mutatingUserId === pendingAction?.profileId}
        />
      )}
    </div>
  );
}
