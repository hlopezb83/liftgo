import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ReturnInspectionDetail = lazy(() => import("@/features/returns/pages/ReturnInspectionDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Entregas">
      <Suspense fallback={<PageFallback />}>
        <ReturnInspectionDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/returns/$id")({
  component: GuardedRoute,
});
