import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const BookingsPage = lazy(() => import("@/features/bookings/pages/BookingsPage"));

export const Route = createFileRoute("/_main/bookings/")({
  component: () => <GuardedPage module="Reservas"><BookingsPage /></GuardedPage>,
});
