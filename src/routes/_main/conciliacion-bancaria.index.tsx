import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";
import { validateBankReconciliationSearch } from "@/lib/navigation/pageSearchSchemas";

const BankReconciliationPage = lazy(() => import("@/features/bank-reconciliation/pages/BankReconciliationPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Conciliación Bancaria">
      <Suspense fallback={<PageFallback />}>
        <BankReconciliationPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/conciliacion-bancaria/")({
  validateSearch: validateBankReconciliationSearch,
  component: GuardedRoute,
});
