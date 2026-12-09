import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const DeliveriesPage = lazy(() => import("@/features/deliveries/pages/DeliveriesPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Entregas">
      <Suspense fallback={<PageFallback />}>
        <DeliveriesPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/deliveries/")({
  component: GuardedRoute,
});
