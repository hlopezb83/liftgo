import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const BankStatementImportsHistoryPage = lazy(() => import("@/features/bank-reconciliation/pages/BankStatementImportsHistoryPage"));

export const Route = createFileRoute("/_main/conciliacion-bancaria/historial")({
  component: () => <GuardedPage module="Conciliación Bancaria"><BankStatementImportsHistoryPage /></GuardedPage>,
});
