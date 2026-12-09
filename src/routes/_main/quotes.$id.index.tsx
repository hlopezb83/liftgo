import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const QuoteDetail = lazy(() => import("@/features/quotes/pages/QuoteDetail"));
const LazyQuoteChargeLegacyReview = lazy(() =>
  import("@/features/invoices").then((m) => ({ default: m.QuoteChargeLegacyReview })),
);

function RouteQuoteChargeLegacyReview(props: { quoteId: string; quoteNumber: string }) {
  return (
    <Suspense fallback={null}>
      <LazyQuoteChargeLegacyReview {...props} />
    </Suspense>
  );
}

function GuardedRoute() {
  return (
    <RoleGuard module="Cotizaciones">
      <Suspense fallback={<PageFallback />}>
        <QuoteDetail LegacyReview={RouteQuoteChargeLegacyReview} />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/quotes/$id/")({
  component: GuardedRoute,
});
