import { createFileRoute, Navigate } from "@tanstack/react-router";
import { RoleGuard } from "@/layouts/RoleGuard";

function GuardedRoute() {
  return (
    <RoleGuard module="Configuración">
      <Navigate to="/settings/operations" replace />
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/settings/company")({
  component: GuardedRoute,
});
