import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const RolePermissionsPage = lazy(() => import("@/features/users/pages/RolePermissionsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Gestión de Usuarios">
      <Suspense fallback={<PageFallback />}>
        <RolePermissionsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/users/permissions")({
  component: GuardedRoute,
});
