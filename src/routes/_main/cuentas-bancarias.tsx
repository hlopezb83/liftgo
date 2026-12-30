import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const BankAccountsPage = lazy(() => import("@/features/bank-reconciliation/pages/BankAccountsPage"));

export const Route = createFileRoute("/_main/cuentas-bancarias")({
  component: () => <GuardedPage module="Cuentas Bancarias"><BankAccountsPage /></GuardedPage>,
});
