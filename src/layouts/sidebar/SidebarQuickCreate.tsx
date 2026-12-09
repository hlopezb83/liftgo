import { AddIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useRolePermissions, useUserRole } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { getAccessLevel } from "@/lib/rbac";

type CreateAction = {
  label: string;
  to: string;
  module: string;
  adminOnly?: boolean;
};

// Mismos módulos/gating que routes-config.tsx:
// - /bookings/new       → adminOnly
// - Todas las demás acciones crean registros y exigen acceso "full".
const ACTIONS: CreateAction[] = [
  { label: "Nueva reserva", to: "/bookings/new", module: "Reservas", adminOnly: true },
  { label: "Nueva cotización", to: "/quotes/new", module: "Cotizaciones" },
  { label: "Nueva factura", to: "/invoices/new", module: "Facturas" },
  { label: "Nuevo cliente", to: "/customers?new=1", module: "Clientes" },
];

export function SidebarQuickCreate() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const navigate = useNavigateTransition();
  const { data: role, isLoading: roleLoading } = useUserRole();
  const { data: permissions, isLoading: permsLoading } = useRolePermissions();

  // CLS: mientras cargan rol/permisos el botón no existe y aparece de golpe.
  // Skeleton con las mismas dimensiones del botón final (size="sm" → h-9,
  // tap target táctil 44px; colapsado → h-9 w-9).
  if (roleLoading || permsLoading) {
    return (
      <div className={collapsed ? "px-2 py-2" : "px-3 py-2"}>
        <Skeleton
          aria-hidden
          className={collapsed ? "h-9 w-9 touch:min-h-11" : "h-9 w-full touch:min-h-11"}
        />
      </div>
    );
  }

  const allowed = ACTIONS.filter((a) => {
    if (a.adminOnly) return role === "admin";
    const access = getAccessLevel(permissions, role ?? undefined, a.module);
    return access === "full";
  });

  if (allowed.length === 0) return null;

  return (
    <div className={collapsed ? "px-2 py-2" : "px-3 py-2"}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            className={collapsed ? "h-9 w-9 p-0" : "w-full justify-start gap-2"}
            aria-label="Crear nuevo"
          >
            <AddIcon className="h-4 w-4" />
            {!collapsed && <span>Nuevo</span>}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side={collapsed ? "right" : "bottom"} align="start">
          {allowed.map((a) => (
            <DropdownMenuItem key={a.to} onSelect={() => navigate(a.to)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
