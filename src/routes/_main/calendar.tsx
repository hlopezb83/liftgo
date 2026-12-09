import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const CalendarPage = lazy(() => import("@/features/calendar/pages/CalendarPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Calendario">
      <Suspense fallback={<PageFallback />}>
        <CalendarPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/calendar")({
  component: GuardedRoute,
});
