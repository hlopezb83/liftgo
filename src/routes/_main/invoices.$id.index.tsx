import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const InvoiceDetail = lazy(() => import("@/features/invoices/pages/InvoiceDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas">
      <Suspense fallback={<PageFallback />}>
        <InvoiceDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/invoices/$id/")({
  component: GuardedRoute,
});
