import { useCallback, useEffect, useRef, useState } from "react";
import { useLiftgoTable } from "@/components/dataTable/v2";
import { SearchBar } from "@/components/forms/SearchBar";
import { SecurityIcon, UsersIcon } from "@/components/icons";
import { ListPageLayout } from "@/components/layout/ListPageLayout";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useToggleDialog } from "@/hooks/useDialogState";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { STAFF_ROLES } from "@/lib/constants";
import { CredentialsDialog } from "../components/CredentialsDialog";
import { DeleteUserDialog } from "../components/DeleteUserDialog";
import { EditNameDialog } from "../components/EditNameDialog";
import { InviteUserDialog } from "../components/InviteUserDialog";
import { RoleBadge } from "../components/RoleBadge";
import { RoleChangeDialog } from "../components/RoleChangeDialog";
import { SetPasswordDialog } from "../components/SetPasswordDialog";
import { UserMobileCard } from "../components/UserMobileCard";
import { useHasModuleAccess } from "../hooks/useHasModuleAccess";
import { useUsersWithRoles, useToggleStatus, type UserRow } from "../hooks/useUserManagement";
import { useUserManagementColumns } from "../hooks/useUserManagementColumns";
import { useUserManagementDialogs } from "../hooks/useUserManagementDialogs";
import { useUserManagementFilters, type UserAccountTab } from "../hooks/useUserManagementFilters";
import type { AppRole } from "../hooks/useUserRole";


type UserItem = UserRow & { id?: string };

export default function UserManagementPage() {
  const navigate = useNavigateTransition();
  const { user: currentUser } = useAuth();
  const { data: users, isLoading, isError, error, refetch } = useUsersWithRoles();
  const toggleStatus = useToggleStatus();
  // R-M13: gestión completa (crear usuarios, cambiar rol, activar/desactivar,
  // resetear contraseña, borrar) sólo con acceso "full" al módulo. Auditor
  // veía los controles y recibía 403 al enviarlos.
  const canManage = useHasModuleAccess("Gestión de Usuarios", "full");
  // Control externo del diálogo de invitación para abrirlo también desde el
  // CTA del EmptyState (mismo patrón que InventoryPage/PartFormDialog).
  const inviteDialog = useToggleDialog();

  const dialogs = useUserManagementDialogs();
  const {
    search,
    setSearch,
    filterRole,
    setFilterRole,
    accountTab,
    setAccountTab,
    internalCount,
    customerCount,
    filtered,
  } = useUserManagementFilters(users);
  // Al limpiar, desmontar la búsqueda cancela también su debounce pendiente.
  const [searchReset, setSearchReset] = useState(0);
  const { setEditTarget, setPasswordTarget, setDeleteTarget, setRoleChangeTarget } = dialogs;

  // Último admin activo: la DB rechaza demotar/desactivar/borrar al único
  // admin (LAST_ADMIN_CANNOT_BE_DEMOTED/DELETED/DEACTIVATED). Con los datos
  // ya en pantalla deshabilitamos los controles en vez de mostrar toast crudo.
  const activeAdmins = (users ?? []).filter((u) => u.role === "admin" && u.is_active);
  const lastAdminId = activeAdmins.length === 1 ? activeAdmins[0].user_id : undefined;

  const toggleMutateRef = useRef(toggleStatus.mutate);
  useEffect(() => {
    toggleMutateRef.current = toggleStatus.mutate;
  });

  const onRoleChange = useCallback(
    (u: UserRow, newRole: AppRole) => setRoleChangeTarget({ user: u, newRole }),
    [setRoleChangeTarget],
  );
  const onToggleStatus = useCallback((userId: string, currentActive: boolean) => {
    toggleMutateRef.current({ userId, isActive: !currentActive });
  }, []);
  const onEdit = useCallback((u: UserRow) => setEditTarget(u), [setEditTarget]);
  const onSetPassword = useCallback((u: UserRow) => setPasswordTarget(u), [setPasswordTarget]);
  const onDelete = useCallback((u: UserRow) => setDeleteTarget(u), [setDeleteTarget]);

  const columns = useUserManagementColumns({
    currentUserId: currentUser?.id,
    isToggling: toggleStatus.isPending,
    canManage,
    lastAdminId,
    onRoleChange,
    onToggleStatus,
    onEdit,
    onSetPassword,
    onDelete,
  });

  const table = useLiftgoTable<UserItem>({
    data: filtered,
    columns,
    getRowId: (u) => u.user_id,
  });


  return (
    <>
      <ListPageLayout<UserItem>
        title="Gestión de Usuarios"
        subtitle="Administra usuarios internos de tu empresa y cuentas del portal de clientes"
        totalCount={filtered.length}
        notice={
          <div>
            <Tabs value={accountTab} onValueChange={(v) => setAccountTab(v as UserAccountTab)}>
              <TabsList>
                <TabsTrigger value="internal">
                  {`Usuarios internos (${internalCount})`}
                </TabsTrigger>
                <TabsTrigger value="customers">
                  {`Clientes (Portal) (${customerCount})`}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            {accountTab === "customers" && (
              <p className="text-xs text-muted-foreground mt-2">
                Cuentas con acceso al portal de clientes. Su rol y baja se administran desde la ficha del cliente.
              </p>
            )}
          </div>
        }
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/users/permissions")}>
              <SecurityIcon className="mr-2 h-4 w-4" />Ver permisos
            </Button>
            {canManage && <InviteUserDialog onCreated={() => {}} open={inviteDialog.open} onOpenChange={inviteDialog.setOpen} />}
          </div>
        }
        filters={
          <div className="flex flex-col sm:flex-row gap-3">
            <SearchBar key={searchReset} value={search} onChange={setSearch} placeholder="Buscar por nombre o correo…" className="flex-1 max-w-md" />
            {accountTab === "internal" && (
              <Select value={filterRole} onValueChange={setFilterRole}>
                <SelectTrigger className="w-full sm:w-[180px]" aria-label="Filtrar por rol"><SelectValue placeholder="Filtrar por rol" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los roles</SelectItem>
                  {STAFF_ROLES.map((r) => (
                    <SelectItem key={r} value={r}><RoleBadge role={r} /></SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        }
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => { void refetch(); }}
        table={table}
        hasActiveFilters={Boolean(search) || (accountTab === "internal" && filterRole !== "all")}
        onClearFilters={() => { setSearch(""); setFilterRole("all"); setSearchReset((value) => value + 1); }}
        emptyMessage={accountTab === "customers" ? "No hay clientes con acceso al portal" : "No hay usuarios"}
        emptyIcon={UsersIcon}
        emptyActionLabel={canManage && accountTab === "internal" ? "Crear usuario" : undefined}
        onEmptyAction={canManage && accountTab === "internal" ? inviteDialog.openDialog : undefined}
        skeletonColumns={6}
        mobileCardRender={(u) => (
          <UserMobileCard
            canManage={canManage}
            u={u}
            actions={{
              currentUserId: currentUser?.id,
              isToggling: toggleStatus.isPending,
              lastAdminId,
              onRoleChange,
              onToggleStatus,
              onEdit,
              onSetPassword,
              onDelete,
            }}
          />
        )}
        mobileKeyExtractor={(u) => u.user_id}
      />

      <DeleteUserDialog user={dialogs.deleteTarget} onClose={() => dialogs.setDeleteTarget(null)} />
      <RoleChangeDialog target={dialogs.roleChangeTarget} onClose={() => dialogs.setRoleChangeTarget(null)} />
      <EditNameDialog user={dialogs.editTarget} onClose={() => dialogs.setEditTarget(null)} />
      <CredentialsDialog email={dialogs.createdEmail} onClose={() => dialogs.setCreatedEmail(null)} />
      <SetPasswordDialog user={dialogs.passwordTarget} onClose={() => dialogs.setPasswordTarget(null)} />
    </>
  );
}
