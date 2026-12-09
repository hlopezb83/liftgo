/* eslint-disable react-refresh/only-export-components */
/**
 * Contexto de organización para la aplicación.
 *
 * Estados separados y explícitos: `loading` (verificando), `error`
 * (no se pudo verificar), `no-membership` (usuario sin empresa válida) y
 * `ready`. Mientras no esté `ready` no debe renderizarse ni consultarse
 * información protegida.
 */
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getOrganizationContext } from "@/lib/organization/organizationContext.functions";
import type { OrganizationContextResult } from "@/lib/organization/resolveOrganizationContext";

export type OrganizationContextState =
  | { status: "signed-out" }
  | { status: "loading" }
  | { status: "error"; code: string; refetch?: () => void }
  | { status: "no-membership"; reason: string }
  | {
    status: "ready";
    organizationId: string;
    memberType: "internal" | "portal";
    customerId: string | null;
  };

const OrgContext = createContext<OrganizationContextState>({ status: "loading" });

const organizationContextKey = (userId?: string) =>
  ["organization-context", userId] as const;

function toState(
  payload: { context: OrganizationContextResult | null; errorCode: string | null } | undefined,
): OrganizationContextState {
  if (!payload) return { status: "loading" };
  if (payload.errorCode || !payload.context) {
    return { status: "error", code: payload.errorCode ?? "unexpected_error" };
  }
  if (payload.context.status === "no_membership") {
    return { status: "no-membership", reason: payload.context.reason };
  }
  return {
    status: "ready",
    organizationId: payload.context.organizationId,
    memberType: payload.context.memberType,
    customerId: payload.context.customerId,
  };
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id;
  const hasUser = !!user;

  const query = useQuery({
    queryKey: organizationContextKey(userId),
    enabled: hasUser,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => getOrganizationContext(),
  });

  const queryRefetch = query.refetch;
  const refetch = useMemo(() => () => { void queryRefetch(); }, [queryRefetch]);

  const value = useMemo<OrganizationContextState>(() => {
    if (authLoading) return { status: "loading" };
    if (!hasUser) return { status: "signed-out" };
    if (query.isError) return { status: "error", code: "context_request_failed", refetch };
    if (query.isPending) return { status: "loading" };
    const resolved = toState(query.data);
    return resolved.status === "error" ? { ...resolved, refetch } : resolved;
  }, [authLoading, hasUser, query.isError, query.isPending, query.data, refetch]);

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrganizationContext(): OrganizationContextState {
  return useContext(OrgContext);
}

/** Organización verificada o `undefined` mientras no esté resuelta. */
export function useVerifiedOrganizationId(): string | undefined {
  const state = useOrganizationContext();
  return state.status === "ready" ? state.organizationId : undefined;
}

/** Cliente del portal verificado (usuario + empresa + cuenta activa). */
export function useVerifiedPortalCustomerId(): string | undefined {
  const state = useOrganizationContext();
  return state.status === "ready" && state.memberType === "portal" && state.customerId
    ? state.customerId
    : undefined;
}
