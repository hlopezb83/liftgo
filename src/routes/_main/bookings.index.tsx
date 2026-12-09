import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const BookingsPage = lazy(() => import("@/features/bookings/pages/BookingsPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Reservas">
      <Suspense fallback={<PageFallback />}>
        <BookingsPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/bookings/")({
  component: GuardedRoute,
});
