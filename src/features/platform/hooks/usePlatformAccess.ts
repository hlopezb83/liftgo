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

const EXACT_PLATFORM_CAPABILITIES: Record<string, PlatformCapability> = {
  "/platform/operators": "operators.read",
  "/platform/integrations": "integrations.read",
  "/platform/fiscal-jobs": "integrations.read",
  "/platform/monitoring": "monitoring.read",
  "/platform/support": "support.read",
  "/platform/organizations": "organizations.read",
};

const PREFIX_PLATFORM_CAPABILITIES: ReadonlyArray<{
  prefix: string;
  anyOf: readonly PlatformCapability[];
}> = [
  { prefix: "/platform/organizations/", anyOf: ["organizations.details"] },
  { prefix: "/platform/catalogs/import", anyOf: ["catalogs.import", "templates.import"] },
  { prefix: "/platform/catalogs", anyOf: ["catalogs.read", "templates.read"] },
  { prefix: "/platform/audit", anyOf: ["audit.read"] },
];

export function canAccessPlatformRoute(access: PlatformAccess, pathname: string): boolean {
  if (!access.isOperator) return false;
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalizedPath === "/platform/security" || normalizedPath === "/platform") return true;
  const exactCap = EXACT_PLATFORM_CAPABILITIES[normalizedPath];
  if (exactCap) return access.capabilities.includes(exactCap);
  const prefixRule = PREFIX_PLATFORM_CAPABILITIES.find((r) => normalizedPath.startsWith(r.prefix));
  if (prefixRule) return prefixRule.anyOf.some((cap) => access.capabilities.includes(cap));
  return false;
}
