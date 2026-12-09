import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CRMPage = lazy(() => import("@/features/crm/pages/CRMPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="CRM / Prospectos">
      <Suspense fallback={<PageFallback />}>
        <CRMPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/crm/")({
  component: GuardedRoute,
});
