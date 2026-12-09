import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import type { BillDetailSheetProps } from "@/features/suppliers";
import { RoleGuard } from "@/layouts/RoleGuard";

const SupplierDetailPage = lazy(() => import("@/features/suppliers/pages/SupplierDetailPage"));
const LazySupplierBillDetailSheet = lazy(() =>
  import("@/features/accounts-payable").then((m) => ({ default: m.SupplierBillDetailSheet })),
);

function RouteSupplierBillDetailSheet(sheetProps: BillDetailSheetProps) {
  return (
    <Suspense fallback={null}>
      <LazySupplierBillDetailSheet {...sheetProps} />
    </Suspense>
  );
}

function GuardedRoute() {
  return (
    <RoleGuard module="Proveedores">
      <Suspense fallback={<PageFallback />}>
        <SupplierDetailPage BillDetailSheet={RouteSupplierBillDetailSheet} />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/suppliers/$id")({
  component: GuardedRoute,
});
