import type { AppRole } from "@/lib/domain/roles";
import { telemetry } from "@/lib/observability/telemetry";
import { createEntityKeys } from "@/lib/query/createEntityKeys";

export type { AppRole };

export type AccessLevel = "full" | "read" | "none";
export type PermissionsMap = Record<string, Record<string, AccessLevel>>;

export const rolePermissionKeys = createEntityKeys("role_permissions");

const userRoleBaseKeys = createEntityKeys("user_role");
export const userRoleKeys = {
  ...userRoleBaseKeys,
  byUser: (userId: string | undefined) => [...userRoleBaseKeys.all, userId] as const,
} as const;

// Priority order when a user has multiple roles: highest privilege wins.
export const ROLE_PRIORITY: readonly AppRole[] = [
  "admin",
  "administrativo",
  "auditor",
  "ventas",
  "dispatcher",
  "mechanic",
  "customer",
];

/** Dispatcher is operational-only in the data layer. Keep stale/custom UI
 * permissions from reopening financial surfaces while migrations roll out. */
export const DISPATCHER_FINANCIAL_MODULES: readonly string[] = [
  "Facturas", "Pagos", "Gastos", "MRR", "Facturas de Proveedor",
  "Flujo de Caja", "Cuentas Bancarias", "Conciliación Bancaria",
];

/** Additional exclusion, never a replacement for module permissions/RLS. */
export function hasFinancialAccess(role: AppRole | null | undefined): boolean {
  return !!role && role !== "dispatcher";
}

export const MODULES = [
  "Dashboard", "Flota", "Reservas", "Calendario", "Entregas",
  "Facturas", "Contratos", "Cotizaciones", "Clientes",
  "CRM / Prospectos", "Mantenimiento", "Daños", "Refacciones",
  "Gastos", "Proveedores", "Reportes", "MRR", "Configuración", "Gestión de Usuarios",
  "Feedback",
  // v7.226.0 · E2E-N10: Auditoría deja de ser always-visible; se gestiona por rol.
  "Auditoría",
  "Facturas de Proveedor", "Flujo de Caja", "Cuentas Bancarias", "Conciliación Bancaria",
] as const;

/** Map sidebar route → module name */
const ROUTE_TO_MODULE: Record<string, string> = {
  "/": "Dashboard",
  "/fleet": "Flota",
  "/bookings": "Reservas",
  "/calendar": "Calendario",
  "/deliveries": "Entregas",
  "/invoices": "Facturas",
  "/invoices/reconciliation": "Facturas",
  "/contracts": "Contratos",
  "/quotes": "Cotizaciones",
  "/customers": "Clientes",
  "/crm": "CRM / Prospectos",
  "/maintenance": "Mantenimiento",
  "/damage": "Daños",
  "/inventory": "Refacciones",
  // Legacy alias redirects to CxP; visibility follows the destination permission.
  "/expenses": "Facturas de Proveedor",
  "/suppliers": "Proveedores",
  "/reports": "Reportes",
  "/mrr": "MRR",
  "/settings/operations": "Configuración",
  "/settings/company": "Configuración",
  "/settings/organizations": "Configuración",
  "/users": "Gestión de Usuarios",
  "/returns": "Entregas",
  "/income-statement": "Reportes",
  "/feedback": "Feedback",
  "/cuentas-por-pagar": "Facturas de Proveedor",
  "/cuentas-por-pagar/antiguedad": "Facturas de Proveedor",
  "/flujo-de-caja": "Flujo de Caja",
  "/cuentas-bancarias": "Cuentas Bancarias",
  "/conciliacion-bancaria": "Conciliación Bancaria",
  "/conciliacion-bancaria/historial": "Conciliación Bancaria",
  // v7.226.0 · E2E-N8/N10: Auditoría gestionable por rol.
  "/audit": "Auditoría",
  "/activity": "Auditoría",
};

/** Public navigation pages that do not require a module permission. */
export const ALWAYS_VISIBLE_ROUTES = ["/changelog", "/help", "/mis-reportes", "/leaderboard"];

/** Helper: get access level for a role+module from the permissions map */
export function getAccessLevel(
  perms: PermissionsMap | undefined,
  role: AppRole | undefined,
  module: string,
): AccessLevel {
  if (!perms || !role) return "none";
  if (role === "dispatcher" && DISPATCHER_FINANCIAL_MODULES.includes(module)) return "none";
  const roleMap = perms[role];
  if (roleMap && !(module in roleMap)) {
    telemetry.warn("RoleGuard", `Módulo "${module}" no existe en role_permissions`, {
      validModules: Object.keys(roleMap),
    });
  }
  return roleMap?.[module] ?? "none";
}

/** Shared by sidebar and shortcuts; income statement shares the operational
 * Reportes module but is a financial-only surface. */
export function getRouteAccessLevel(
  perms: PermissionsMap | undefined,
  role: AppRole | undefined,
  pathname: string,
): AccessLevel {
  const path = pathname.split(/[?#]/)[0];
  if (path === "/income-statement" && !hasFinancialAccess(role)) return "none";
  const route = Object.keys(ROUTE_TO_MODULE)
    .sort((a, b) => b.length - a.length)
    .find((key) => path === key || (key !== "/" && path.startsWith(`${key}/`)));
  return route ? getAccessLevel(perms, role, ROUTE_TO_MODULE[route]) : "none";
}

/** One visibility policy for the sidebar and quick navigation. */
export function getNavigationAccessLevel(
  perms: PermissionsMap | undefined,
  role: AppRole | undefined,
  pathname: string,
): AccessLevel {
  if (!perms || !role) return "none";
  const path = pathname.split(/[?#]/)[0];
  if (ALWAYS_VISIBLE_ROUTES.includes(path)) return "full";
  return getRouteAccessLevel(perms, role, path);
}
