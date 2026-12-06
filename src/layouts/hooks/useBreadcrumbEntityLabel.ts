import { useIsRestoring, useQuery } from "@tanstack/react-query";
import { getNavigationAccessLevel, useRolePermissions, useUserRole } from "@/features/users";
import { breadcrumbLabelQueries } from "../lib/breadcrumbLabelQueries";
import type { BreadcrumbFilter, BreadcrumbResolver } from "../lib/queryKeys";

const ID_REGEX = /^[0-9a-f-]{20,}$/i;

/**
 * Devuelve un string si `value` es string no vacío, o `null`.
 * Tipado estricto: nunca usa `as`.
 */
function pickString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

const RESOLVERS: Record<string, BreadcrumbResolver> = {
  fleet: {
    table: "forklifts",
    select: "name,model,manufacturer",
    format: (r) => {
      const parts = [pickString(r.manufacturer), pickString(r.model)].filter(Boolean).join(" ");
      return parts || pickString(r.name);
    },
  },
  invoices: {
    table: "invoices",
    select: "invoice_number",
    format: (r) => pickString(r.invoice_number),
  },
  quotes: {
    table: "quotes",
    select: "quote_number",
    format: (r) => pickString(r.quote_number),
  },
  customers: {
    table: "customers",
    select: "name",
    format: (r) => pickString(r.name),
  },
  contracts: {
    table: "contracts",
    select: "contract_number",
    format: (r) => pickString(r.contract_number),
  },
  bookings: {
    table: "bookings",
    select: "booking_number,customer_name",
    format: (r) => pickString(r.booking_number) ?? pickString(r.customer_name),
  },
  deliveries: {
    table: "deliveries",
    select: "delivery_number",
    format: (r) => pickString(r.delivery_number),
  },
  returns: {
    table: "return_inspections",
    select: "inspection_number",
    format: (r) => pickString(r.inspection_number),
  },
  suppliers: {
    table: "suppliers",
    select: "name",
    format: (r) => pickString(r.name),
  },
};

function useCanAccessBreadcrumbRoute(pathname: string): boolean {
  const isRestoring = useIsRestoring();
  const { data: role, isLoading: roleLoading, isError: roleError } = useUserRole();
  const { data: perms, isLoading: permsLoading, isError: permsError } = useRolePermissions();
  if (isRestoring || roleLoading || permsLoading || roleError || permsError) return false;
  return getNavigationAccessLevel(perms, role ?? undefined, pathname) !== "none";
}

function resolveBreadcrumbTarget(pathname: string): { id: string | null; resolver: BreadcrumbResolver | null } {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) return { id: null, resolver: null };
  const resolver = RESOLVERS[segments[0]] ?? null;
  if (!resolver || !ID_REGEX.test(segments[1])) return { id: null, resolver: null };
  return { id: segments[1], resolver };
}

export function useBreadcrumbEntityLabel(pathname: string) {
  const canAccessRoute = useCanAccessBreadcrumbRoute(pathname);
  const { id, resolver } = resolveBreadcrumbTarget(pathname);
  const filter: BreadcrumbFilter = {
    table: resolver?.table ?? null,
    select: resolver?.select ?? null,
    id,
  };

  const query = useQuery({
    ...breadcrumbLabelQueries.list(filter),
    enabled: canAccessRoute && !!resolver && !!id,
    select: (row) => (row && resolver ? resolver.format(row) : null),
  });

  return {
    targetSegment: id,
    label: canAccessRoute ? (query.data ?? null) : null,
    isLoading: canAccessRoute && query.isLoading,
  };
}
