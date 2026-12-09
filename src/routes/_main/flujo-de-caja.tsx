import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CashFlowPage = lazy(() => import("@/features/cash-flow/pages/CashFlowPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Flujo de Caja">
      <Suspense fallback={<PageFallback />}>
        <CashFlowPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/flujo-de-caja")({
  component: GuardedRoute,
});
