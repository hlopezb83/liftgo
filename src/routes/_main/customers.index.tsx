import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CustomersPage = lazy(() => import("@/features/customers/pages/CustomersPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Clientes">
      <Suspense fallback={<PageFallback />}>
        <CustomersPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/customers/")({
  component: GuardedRoute,
});
