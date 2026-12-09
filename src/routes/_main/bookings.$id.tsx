import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const BookingDetail = lazy(() => import("@/features/bookings/pages/BookingDetail"));

function GuardedRoute() {
  return (
    <RoleGuard module="Reservas">
      <Suspense fallback={<PageFallback />}>
        <BookingDetail />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/bookings/$id")({
  component: GuardedRoute,
});
