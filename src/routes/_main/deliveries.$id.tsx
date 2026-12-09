import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const DeliveryDetail = lazy(() => import("@/features/deliveries/pages/DeliveryDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Entregas">
      <Suspense fallback={<PageFallback />}>
        <DeliveryDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/deliveries/$id")({
  component: GuardedRoute,
});
