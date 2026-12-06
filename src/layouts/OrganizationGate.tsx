import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganizationContext } from "@/contexts/OrganizationContext";
import type { ReactNode } from "react";

const REASON_TEXT: Record<string, string> = {
  no_membership: "Tu cuenta todavía no está asignada a una empresa.",
  ambiguous_membership: "Tu cuenta tiene asignaciones de empresa inconsistentes.",
  // Tramo 9: la empresa fue suspendida por el operador de la plataforma.
  organization_inactive: "La empresa de tu cuenta está suspendida o no está disponible.",
  portal_account_missing: "No encontramos tu acceso de cliente en esta empresa.",
  portal_account_inactive: "Tu acceso de cliente está suspendido o cancelado.",
  portal_organization_mismatch: "Tu acceso de cliente no corresponde a esta empresa.",
};

/**
 * Bloquea el contenido protegido hasta que la empresa esté verificada.
 * `fallback` se muestra durante la verificación.
 */
export function OrganizationGate(
  { children, fallback }: { children: ReactNode; fallback?: ReactNode },
) {
  const state = useOrganizationContext();
  const { signOut } = useAuth();

  if (state.status === "loading" || state.status === "signed-out") {
    return <>{fallback ?? null}</>;
  }

  if (state.status === "error" || state.status === "no-membership") {
    const message = state.status === "error"
      ? "No pudimos verificar la empresa de tu cuenta. Inténtalo de nuevo en unos momentos."
      : REASON_TEXT[state.reason] ?? "Tu cuenta no tiene acceso a una empresa.";
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-sm text-center space-y-3">
          <p className="text-lg font-medium">Acceso no disponible</p>
          <p className="text-sm text-muted-foreground">{message}</p>
          <p className="text-xs text-muted-foreground/80">
            Solicita apoyo al administrador de tu empresa.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {state.status === "error" && state.refetch && (
              <Button type="button" variant="outline" size="sm" onClick={state.refetch}>
                Reintentar
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => { void signOut(); }}>
              Cerrar sesión
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
