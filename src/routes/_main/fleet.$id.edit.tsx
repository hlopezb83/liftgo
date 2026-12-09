import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ForkliftForm = lazy(() => import("@/features/fleet/pages/ForkliftForm"));

function GuardedRoute() {
  return (
    <RoleGuard module="Flota" minAccess="full">
      <Suspense fallback={<PageFallback />}>
        <ForkliftForm />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/fleet/$id/edit")({
  component: GuardedRoute,
});
