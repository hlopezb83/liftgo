import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const OperationsSetupPage = lazy(() => import("@/features/operations/pages/OperationsSetupPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Configuración">
      <Suspense fallback={<PageFallback />}>
        <OperationsSetupPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/settings/operations")({
  component: GuardedRoute,
});
