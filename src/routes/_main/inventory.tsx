import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const InventoryPage = lazy(() => import("@/features/inventory/pages/InventoryPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Refacciones">
      <Suspense fallback={<PageFallback />}>
        <InventoryPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/inventory")({
  component: GuardedRoute,
});
