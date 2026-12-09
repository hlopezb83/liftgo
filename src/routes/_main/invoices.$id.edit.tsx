import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const InvoiceForm = lazy(() => import("@/features/invoices/pages/InvoiceForm"));

function GuardedRoute() {
  return (
    <RoleGuard module="Facturas" minAccess="full">
      <Suspense fallback={<PageFallback />}>
        <InvoiceForm />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/invoices/$id/edit")({
  component: GuardedRoute,
});
