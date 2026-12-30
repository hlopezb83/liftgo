import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const AgingReportPage = lazy(() => import("@/features/accounts-payable/pages/AgingReportPage"));

export const Route = createFileRoute("/_main/cuentas-por-pagar/antiguedad")({
  component: () => <GuardedPage module="Facturas de Proveedor"><AgingReportPage /></GuardedPage>,
});
