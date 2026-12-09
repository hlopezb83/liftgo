import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, type ReactElement } from "react";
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

// Guards declarativos preservados de la config de rutas Classic
// (mismo patrón que wrapWithGuards en el router previo).
const module = "Proveedores";
const minAccess: "read" | "full" | undefined = undefined;

function GuardedRoute() {
  let element: ReactElement = (
    <Suspense fallback={<PageFallback />}>
      <SupplierDetailPage BillDetailSheet={RouteSupplierBillDetailSheet} />
    </Suspense>
  );
  if (module) element = <RoleGuard module={module} minAccess={minAccess ?? "read"}>{element}</RoleGuard>;
  return element;
}

export const Route = createFileRoute("/_main/suppliers/$id")({
  component: GuardedRoute,
});
