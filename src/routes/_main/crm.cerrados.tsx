import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CRMClosedPage = lazy(() => import("@/features/crm/pages/CRMClosedPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="CRM / Prospectos">
      <Suspense fallback={<PageFallback />}>
        <CRMClosedPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/crm/cerrados")({
  component: GuardedRoute,
});
