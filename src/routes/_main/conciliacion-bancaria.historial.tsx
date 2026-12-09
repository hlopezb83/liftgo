import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const BankStatementImportsHistoryPage = lazy(() => import("@/features/bank-reconciliation/pages/BankStatementImportsHistoryPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Conciliación Bancaria">
      <Suspense fallback={<PageFallback />}>
        <BankStatementImportsHistoryPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/conciliacion-bancaria/historial")({
  component: GuardedRoute,
});
