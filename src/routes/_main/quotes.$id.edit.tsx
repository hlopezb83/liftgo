import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const QuoteForm = lazy(() => import("@/features/quotes/pages/QuoteForm"));

function GuardedRoute() {
  return (
    <RoleGuard module="Cotizaciones" minAccess="full">
      <Suspense fallback={<PageFallback />}>
        <QuoteForm />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/quotes/$id/edit")({
  component: GuardedRoute,
});
