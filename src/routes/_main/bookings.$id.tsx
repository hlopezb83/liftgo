import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const BookingDetail = lazy(() => import("@/features/bookings/pages/BookingDetail"));

export const Route = createFileRoute("/_main/bookings/$id")({
  component: () => <GuardedPage module="Reservas"><BookingDetail /></GuardedPage>,
});
