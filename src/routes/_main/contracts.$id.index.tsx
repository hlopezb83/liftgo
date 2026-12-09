import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ContractDetail = lazy(() => import("@/features/contracts/pages/ContractDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Contratos">
      <Suspense fallback={<PageFallback />}>
        <ContractDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/contracts/$id/")({
  component: GuardedRoute,
});
