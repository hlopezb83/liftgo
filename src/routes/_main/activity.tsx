import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ActivityPage = lazy(() => import("@/features/audit/pages/ActivityPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Auditoría">
      <Suspense fallback={<PageFallback />}>
        <ActivityPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/activity")({
  component: GuardedRoute,
});
