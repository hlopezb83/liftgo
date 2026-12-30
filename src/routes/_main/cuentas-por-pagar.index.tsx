import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CuentasPorPagarPage = lazy(() => import("@/features/accounts-payable/pages/CuentasPorPagarPage"));

export const Route = createFileRoute("/_main/cuentas-por-pagar/")({
  component: () => <GuardedPage module="Facturas de Proveedor"><CuentasPorPagarPage /></GuardedPage>,
});
