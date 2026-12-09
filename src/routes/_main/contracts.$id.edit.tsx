import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ContractForm = lazy(() => import("@/features/contracts/pages/ContractForm"));

function GuardedRoute() {
  return (
    <RoleGuard module="Contratos" minAccess="full">
      <Suspense fallback={<PageFallback />}>
        <ContractForm />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/contracts/$id/edit")({
  component: GuardedRoute,
});
