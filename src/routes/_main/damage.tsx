import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const DamageTrackingPage = lazy(() => import("@/features/damage/pages/DamageTrackingPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Daños">
      <Suspense fallback={<PageFallback />}>
        <DamageTrackingPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/damage")({
  component: GuardedRoute,
});
