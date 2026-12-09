import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CuentasPorPagarPage = lazy(() => import("@/features/accounts-payable/pages/CuentasPorPagarPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas de Proveedor">
      <Suspense fallback={<PageFallback />}>
        <CuentasPorPagarPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/cuentas-por-pagar/")({
  component: GuardedRoute,
});
