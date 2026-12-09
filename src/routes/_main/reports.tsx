import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ReportsPage = lazy(() => import("@/features/reports/pages/ReportsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Reportes">
      <Suspense fallback={<PageFallback />}>
        <ReportsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/reports")({
  component: GuardedRoute,
});
