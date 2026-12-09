import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const ContractsPage = lazy(() => import("@/features/contracts/pages/ContractsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Contratos">
      <Suspense fallback={<PageFallback />}>
        <ContractsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/contracts/")({
  component: GuardedRoute,
});
