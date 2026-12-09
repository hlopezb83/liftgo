import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const QuotesPage = lazy(() => import("@/features/quotes/pages/QuotesPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Cotizaciones">
      <Suspense fallback={<PageFallback />}>
        <QuotesPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/quotes/")({
  component: GuardedRoute,
});
