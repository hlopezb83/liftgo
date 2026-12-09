import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { AdminRouteGuard } from "@/layouts/AdminRouteGuard";
import { RoleGuard } from "@/layouts/RoleGuard";

const BookingForm = lazy(() => import("@/features/bookings/pages/BookingForm"));

function GuardedRoute() {
  return (
    <AdminRouteGuard module="Reservas">
      <RoleGuard module="Reservas" minAccess="full">
        <Suspense fallback={<PageFallback />}>
          <BookingForm />
        </Suspense>
      </RoleGuard>
    </AdminRouteGuard>
  );
}

export const Route = createFileRoute("/_main/bookings/new")({
  component: GuardedRoute,
});
