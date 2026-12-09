import { useIsRestoring } from "@tanstack/react-query";
import { useRolePermissions, useUserRole } from "@/hooks/rbac";
import { NoAccess } from "@/layouts/NoAccess";
import { getAccessLevel, hasFinancialAccess, type AccessLevel, type AppRole } from "@/lib/rbac";
import type { ReactNode } from "react";

interface RoleGuardProps {
  module?: string;
  financial?: boolean;
  minAccess?: AccessLevel;
  allowedRoles?: readonly AppRole[];
  children: ReactNode;
  fallback?: ReactNode;
}

const ACCESS_HIERARCHY: AccessLevel[] = ["none", "read", "full"];

function hasSufficientAccess(level: AccessLevel, required: AccessLevel): boolean {
  return ACCESS_HIERARCHY.indexOf(level) >= ACCESS_HIERARCHY.indexOf(required);
}

function resolveGuardReason(args: {
  loading: boolean;
  error: boolean;
  role: string | null | undefined;
}): "loading" | "error" | "no-role" | "ok" {
  if (args.loading) return "loading";
  if (args.error) return "error";
  if (!args.role) return "no-role";
  return "ok";
}

function renderFallback(fallback: ReactNode | undefined, node: ReactNode) {
  // R6-B1: distinguir explícitamente `undefined` (usar NoAccess por defecto)
  // vs `null` u otro ReactNode (usar el fallback tal cual, incluido null → nada).
  return <>{fallback === undefined ? node : fallback}</>;
}

function isRoleDenied(role: AppRole | null | undefined, allowedRoles: readonly AppRole[] | undefined, financial: boolean) {
  return (financial && !hasFinancialAccess(role)) ||
    (!!allowedRoles && (!role || !allowedRoles.includes(role)));
}

export function RoleGuard({ module, financial = false, minAccess = "read", allowedRoles, children, fallback }: RoleGuardProps) {
  const isRestoring = useIsRestoring();
  const { data: role, isLoading: roleLoading, isError: roleError } = useUserRole();
  const { data: perms, isLoading: permsLoading, isError: permsError } = useRolePermissions();

  // G-C1: mismo criterio que AuthGuard (R7 Bloque 17b). Durante la restauración
  // del caché persistido `isLoading` es false con `data` undefined y el guard
  // renderizaba NoAccess a usuarios que sí tienen acceso.
  const loading = isRestoring || roleLoading || permsLoading;
  const error = roleError || permsError;
  const reason = resolveGuardReason({ loading, error, role });

  if (reason === "loading") return null;
  if (reason === "error") return renderFallback(fallback, <NoAccess module={module} reason="error" />);
  if (reason === "no-role") return renderFallback(fallback, <NoAccess module={module} reason="no-role" />);

  if (isRoleDenied(role, allowedRoles, financial)) {
    return renderFallback(fallback, <NoAccess module={module} reason="role-forbidden" />);
  }

  if (!module) return <>{children}</>;

  const level = getAccessLevel(perms, role ?? undefined, module);
  if (!hasSufficientAccess(level, minAccess)) {
    return renderFallback(
      fallback,
      <NoAccess module={module} reason="forbidden" requiredAccess={minAccess} currentAccess={level} />,
    );
  }

  return <>{children}</>;
}
