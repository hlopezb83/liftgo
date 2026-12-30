import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CalendarPage = lazy(() => import("@/features/calendar/pages/CalendarPage"));

export const Route = createFileRoute("/_main/calendar")({
  component: () => <GuardedPage module="Calendario"><CalendarPage /></GuardedPage>,
});
