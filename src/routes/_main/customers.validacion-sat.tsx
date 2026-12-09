import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";
import { validateSatValidationSearch } from "@/lib/navigation/pageSearchSchemas";

const CustomersSatValidationPage = lazy(() => import("@/features/customers/pages/CustomersSatValidationPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Clientes" minAccess="full">
      <Suspense fallback={<PageFallback />}>
        <CustomersSatValidationPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/customers/validacion-sat")({
  validateSearch: validateSatValidationSearch,
  component: GuardedRoute,
});
