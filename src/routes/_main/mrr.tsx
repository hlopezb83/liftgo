import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const MrrDetailPage = lazy(() => import("@/features/dashboard/pages/MrrDetailPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="MRR">
      <Suspense fallback={<PageFallback />}>
        <MrrDetailPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/mrr")({
  component: GuardedRoute,
});
