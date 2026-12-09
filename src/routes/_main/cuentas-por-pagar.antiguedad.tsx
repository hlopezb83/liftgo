import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const AgingReportPage = lazy(() => import("@/features/accounts-payable/pages/AgingReportPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas de Proveedor">
      <Suspense fallback={<PageFallback />}>
        <AgingReportPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/cuentas-por-pagar/antiguedad")({
  component: GuardedRoute,
});
