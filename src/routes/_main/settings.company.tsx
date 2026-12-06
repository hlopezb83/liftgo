import { createFileRoute, Navigate } from "@tanstack/react-router";
import { RoleGuard } from "@/layouts/RoleGuard";
import type { ReactElement } from "react";

// Guards declarativos preservados de la config de rutas Classic
// (mismo patrón que wrapWithGuards en el router previo).
const module = "Configuración";
const minAccess: "read" | "full" | undefined = undefined;

function GuardedRoute() {
  let element: ReactElement = <Navigate to="/settings/operations" replace />;
  if (module) element = <RoleGuard module={module} minAccess={minAccess ?? "read"}>{element}</RoleGuard>;
  return element;
}

export const Route = createFileRoute("/_main/settings/company")({
  component: GuardedRoute,
});
