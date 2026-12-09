import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const AuditTrailPage = lazy(() => import("@/features/audit/pages/AuditTrailPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Auditoría">
      <Suspense fallback={<PageFallback />}>
        <AuditTrailPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/audit")({
  component: GuardedRoute,
});
