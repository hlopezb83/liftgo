import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const SuppliersPage = lazy(() => import("@/features/suppliers/pages/SuppliersPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Proveedores">
      <Suspense fallback={<PageFallback />}>
        <SuppliersPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/suppliers/")({
  component: GuardedRoute,
});
