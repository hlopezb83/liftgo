import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const UserManagementPage = lazy(() => import("@/features/users/pages/UserManagementPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Gestión de Usuarios">
      <Suspense fallback={<PageFallback />}>
        <UserManagementPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/users/")({
  component: GuardedRoute,
});
