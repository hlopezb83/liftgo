import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ReturnInspectionPage = lazy(() => import("@/features/returns/pages/ReturnInspectionPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Entregas">
      <Suspense fallback={<PageFallback />}>
        <ReturnInspectionPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/returns/")({
  component: GuardedRoute,
});
