import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CustomerDetailPage = lazy(() => import("@/features/customers/pages/CustomerDetailPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Clientes">
      <Suspense fallback={<PageFallback />}>
        <CustomerDetailPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/customers/$id")({
  component: GuardedRoute,
});
