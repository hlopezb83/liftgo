import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { PlatformAccess, PlatformCapability } from "@/lib/auth/platformAccess.types";
import { getPlatformAccessFn } from "../lib/platformAccess.functions";
import { platformKeys } from "../lib/queryKeys";

export const PlatformAccessContext = createContext<PlatformAccess | null>(null);

export function usePlatformAccessStatus() {
  const { user } = useAuth();
  return useQuery({
    queryKey: platformKeys.access(user?.id),
    enabled: !!user?.id,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    meta: { silent: true },
    queryFn: () => getPlatformAccessFn(),
  });
}

export function usePlatformCapabilities() {
  const access = useContext(PlatformAccessContext);
  const can = useCallback((capability: PlatformCapability) =>
    access?.isOperator === true && access.capabilities.includes(capability), [access]);
  return { access, can };
}

export function canAccessPlatformRoute(access: PlatformAccess, pathname: string): boolean {
  const can = (capability: PlatformCapability) => access.capabilities.includes(capability);
  if (!access.isOperator) return false;
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalizedPath === "/platform/security") return true;
  if (normalizedPath === "/platform/operators") return can("operators.read");
  if (normalizedPath === "/platform/integrations") return can("integrations.read");
  if (normalizedPath === "/platform/fiscal-jobs") return can("integrations.read");
  if (normalizedPath === "/platform/monitoring") return can("monitoring.read");
  if (normalizedPath === "/platform/support") return can("support.read");
  if (normalizedPath.startsWith("/platform/organizations/")) return can("organizations.details");
  if (normalizedPath === "/platform/organizations") return can("organizations.read");
  if (normalizedPath.startsWith("/platform/catalogs/import")) return can("catalogs.import") || can("templates.import");
  if (normalizedPath.startsWith("/platform/catalogs")) return can("catalogs.read") || can("templates.read");
  if (normalizedPath.startsWith("/platform/audit")) return can("audit.read");
  return normalizedPath === "/platform";
}
