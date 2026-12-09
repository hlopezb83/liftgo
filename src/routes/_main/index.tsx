import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { HomeRedirect } from "@/app-routes/HomeRedirect";
import { PageFallback } from "@/app-routes/RouteSkeletons";

const DashboardLazy = lazy(() => import("@/features/dashboard/pages/Dashboard"));

function HomeRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <HomeRedirect Dashboard={DashboardLazy} />
    </Suspense>
  );
}

export const Route = createFileRoute("/_main/")({
  component: HomeRoute,
});
