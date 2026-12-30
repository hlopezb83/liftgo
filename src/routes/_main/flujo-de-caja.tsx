import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CashFlowPage = lazy(() => import("@/features/cash-flow/pages/CashFlowPage"));

export const Route = createFileRoute("/_main/flujo-de-caja")({
  component: () => <GuardedPage module="Flujo de Caja"><CashFlowPage /></GuardedPage>,
});
