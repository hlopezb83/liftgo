import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ForkliftDetail = lazy(() => import("@/features/fleet/pages/ForkliftDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Flota">
      <Suspense fallback={<PageFallback />}>
        <ForkliftDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/fleet/$id/")({
  component: GuardedRoute,
});
