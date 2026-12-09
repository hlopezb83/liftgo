import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { validatePortalStatementSearch } from "@/lib/navigation/pageSearchSchemas";

const PortalStatement = lazy(() => import("@/features/portal/pages/PortalStatement"));

export const Route = createFileRoute("/_portal/portal/estado-cuenta")({
  validateSearch: validatePortalStatementSearch,
  component: () => (
    <Suspense fallback={<PageFallback />}>
      <PortalStatement />
    </Suspense>
  ),
});
