import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";
import { validateBankReconciliationSearch } from "@/lib/navigation/pageSearchSchemas";

const BankReconciliationPage = lazy(() => import("@/features/bank-reconciliation/pages/BankReconciliationPage"));

export const Route = createFileRoute("/_main/conciliacion-bancaria/")({
  validateSearch: validateBankReconciliationSearch,
  component: () => <GuardedPage module="Conciliación Bancaria"><BankReconciliationPage /></GuardedPage>,
});
