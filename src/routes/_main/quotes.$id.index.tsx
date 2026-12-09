import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, type ReactElement } from "react";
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

// Guards declarativos preservados de la config de rutas Classic
// (mismo patrón que wrapWithGuards en el router previo).
const module = "Cotizaciones";
const minAccess: "read" | "full" | undefined = undefined;

function GuardedRoute() {
  let element: ReactElement = (
    <Suspense fallback={<PageFallback />}>
      <QuoteDetail LegacyReview={RouteQuoteChargeLegacyReview} />
    </Suspense>
  );
  if (module) element = <RoleGuard module={module} minAccess={minAccess ?? "read"}>{element}</RoleGuard>;
  return element;
}

export const Route = createFileRoute("/_main/quotes/$id/")({
  component: GuardedRoute,
});
