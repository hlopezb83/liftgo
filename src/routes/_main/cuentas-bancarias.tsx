import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const BankAccountsPage = lazy(() => import("@/features/bank-reconciliation/pages/BankAccountsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Cuentas Bancarias">
      <Suspense fallback={<PageFallback />}>
        <BankAccountsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/cuentas-bancarias")({
  component: GuardedRoute,
});
