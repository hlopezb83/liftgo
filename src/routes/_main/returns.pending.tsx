import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const PendingReturnsPage = lazy(() => import("@/features/returns/pages/PendingReturnsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Entregas">
      <Suspense fallback={<PageFallback />}>
        <PendingReturnsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/returns/pending")({
  component: GuardedRoute,
});
