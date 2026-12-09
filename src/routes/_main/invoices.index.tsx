import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const InvoicesPage = lazy(() => import("@/features/invoices/pages/InvoicesPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas">
      <Suspense fallback={<PageFallback />}>
        <InvoicesPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/invoices/")({
  component: GuardedRoute,
});
