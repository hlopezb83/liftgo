import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const MaintenancePage = lazy(() => import("@/features/maintenance/pages/MaintenancePage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Mantenimiento">
      <Suspense fallback={<PageFallback />}>
        <MaintenancePage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/maintenance")({
  component: GuardedRoute,
});
