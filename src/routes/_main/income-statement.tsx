import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const IncomeStatementPage = lazy(() => import("@/features/reports/pages/IncomeStatementPage"));

function GuardedRoute() {
  return (
    <RoleGuard financial module="Reportes">
      <Suspense fallback={<PageFallback />}>
        <IncomeStatementPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/income-statement")({
  component: GuardedRoute,
});
