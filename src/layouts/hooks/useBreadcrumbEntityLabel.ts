import { useIsRestoring, useQuery } from "@tanstack/react-query";
import { useRolePermissions, useUserRole } from "@/hooks/rbac";
import {
  breadcrumbLabelQueries,
  resolveBreadcrumbTarget,
  type BreadcrumbFilter,
} from "@/lib/navigation/breadcrumbResolvers";
import { getNavigationAccessLevel } from "@/lib/rbac";

function useCanAccessBreadcrumbRoute(pathname: string): boolean {
  const isRestoring = useIsRestoring();
  const { data: role, isLoading: roleLoading, isError: roleError } = useUserRole();
  const { data: perms, isLoading: permsLoading, isError: permsError } = useRolePermissions();
  if (isRestoring || roleLoading || permsLoading || roleError || permsError) return false;
  return getNavigationAccessLevel(perms, role ?? undefined, pathname) !== "none";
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
