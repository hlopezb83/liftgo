import { useMemo } from "react";
import type { ColumnDef } from "@/components/dataTable/v2";
import { DeleteIcon, EditIcon, KeyIcon, SecurityIcon as ShieldIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { STAFF_ROLES } from "@/lib/constants";
import { formatDateMty } from "@/lib/format/dateFormats";
import { RoleBadge } from "../components/RoleBadge";
import type { UserRow } from "./useUserManagement";
import type { AppRole } from "./useUserRole";

type UserItem = UserRow & { id?: string };

interface Params {
  currentUserId?: string;
  isToggling: boolean;
  /** R-M13: sólo admins pueden cambiar rol, activar/desactivar, resetear
   *  contraseña y borrar. En modo lectura ocultamos los controles para no
   *  mostrarle al auditor botones que el servidor rechaza con 403. */
  canManage?: boolean;
  /** Único admin activo: la DB protege su democión/desactivación/borrado;
   *  deshabilitamos los controles para no mostrar el toast crudo. */
  lastAdminId?: string;
  onRoleChange: (u: UserRow, role: AppRole) => void;
  onToggleStatus: (userId: string, active: boolean) => void;
  onEdit: (u: UserRow) => void;
  onSetPassword: (u: UserRow) => void;
  onDelete: (u: UserRow) => void;
}

export function useUserManagementColumns({
  currentUserId, isToggling, canManage = true, lastAdminId, onRoleChange, onToggleStatus, onEdit, onSetPassword, onDelete,
}: Params): ColumnDef<UserItem>[] {
  return useMemo<ColumnDef<UserItem>[]>(() => {
    const base: ColumnDef<UserItem>[] = [
      {
        id: "full_name",
        header: "Nombre",
        accessorFn: (u) => u.full_name ?? "",
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = u.user_id === currentUserId;
          return (
            <div className="flex items-center gap-2 font-medium">
              {u.full_name ?? "—"}
              {isSelf && <Badge variant="outline" className="text-3xs px-1.5">Tú</Badge>}
              {u.role === "customer" && <Badge variant="secondary" className="text-3xs px-1.5">Portal cliente</Badge>}
            </div>
          );
        },
      },
      {
        id: "email",
        header: "Correo electrónico",
        accessorFn: (u) => u.email ?? "",
        cell: ({ row }) => <span className="text-muted-foreground text-sm break-all">{row.original.email ?? "—"}</span>,
      },
      {
        id: "created_at",
        header: "Fecha de Registro",
        accessorKey: "created_at",
        cell: ({ row }) => <span className="text-muted-foreground text-sm">{formatDateMty(row.original.created_at)}</span>,
      },
      {
        id: "role",
        header: "Rol",
        accessorKey: "role",
        cell: ({ row }) => {
          if (!canManage || row.original.user_id === lastAdminId) {
            return (
              <span title={row.original.user_id === lastAdminId ? "Único admin activo: no se puede cambiar su rol" : undefined}>
                <RoleBadge role={row.original.role} />
              </span>
            );
          }
          // BL-R8-22: el Select solo contiene STAFF_ROLES; para un rol
          // no-staff (customer) SelectValue quedaba vacío. Badge read-only.
          if (!row.original.role || !STAFF_ROLES.includes(row.original.role as Exclude<AppRole, "customer">)) {
            return (
              <span title="Los usuarios cliente no se gestionan desde aquí">
                <RoleBadge role={row.original.role} />
              </span>
            );
          }
          return (
            <Select value={row.original.role ?? ""} onValueChange={(val) => onRoleChange(row.original, val as AppRole)}>
              <SelectTrigger
                className="w-[160px]"
                aria-label={`Rol de ${row.original.full_name || row.original.email}`}
                onClick={(e) => e.stopPropagation()}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAFF_ROLES.map((r) => (
                  <SelectItem key={r} value={r}><RoleBadge role={r} /></SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        },
      },
      {
        id: "status",
        header: "Estado",
        accessorFn: (u) => (u.is_active ? "Activo" : "Inactivo"),
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = u.user_id === currentUserId;
          if (!canManage || isSelf || u.user_id === lastAdminId) {
            return (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <ShieldIcon className="h-3.5 w-3.5" /> {u.is_active ? "Activo" : "Inactivo"}
              </div>
            );
          }
          const accountName = u.full_name?.trim() || u.email || "este usuario";
          return (
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
              <Switch checked={u.is_active} aria-label={`Estado de ${accountName}`} onCheckedChange={() => onToggleStatus(u.user_id, u.is_active)} disabled={isToggling} />
              <span className="text-xs text-muted-foreground">{u.is_active ? "Activo" : "Inactivo"}</span>
            </div>
          );
        },
      },
    ];

    if (!canManage) return base;

    return [
      ...base,
      {
        id: "actions",
        header: "Acciones",
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = u.user_id === currentUserId;
          return (
            <div className="flex gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
              <Button variant="ghost" size="icon" title="Editar nombre" aria-label="Editar nombre" onClick={() => onEdit(u)}>
                <EditIcon className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" title="Asignar contraseña" aria-label="Asignar contraseña" onClick={() => onSetPassword(u)}>
                <KeyIcon className="h-4 w-4" />
              </Button>
              {!isSelf && u.user_id !== lastAdminId && u.role !== "customer" && (
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" title="Eliminar usuario" aria-label="Eliminar usuario" onClick={() => onDelete(u)}>
                  <DeleteIcon className="h-4 w-4" />
                </Button>
              )}
            </div>
          );
        },
      },
    ];
  }, [currentUserId, isToggling, canManage, lastAdminId, onRoleChange, onToggleStatus, onEdit, onSetPassword, onDelete]);
}
