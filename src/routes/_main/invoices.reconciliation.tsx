import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const InvoicesReconciliation = lazy(() => import("@/features/invoices/pages/InvoicesReconciliation"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas">
      <Suspense fallback={<PageFallback />}>
        <InvoicesReconciliation />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/invoices/reconciliation")({
  component: GuardedRoute,
});
