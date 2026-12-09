import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const FleetPage = lazy(() => import("@/features/fleet/pages/FleetPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Flota">
      <Suspense fallback={<PageFallback />}>
        <FleetPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/fleet/")({
  component: GuardedRoute,
});
