import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ReportsPage = lazy(() => import("@/features/reports/pages/ReportsPage"));

export const Route = createFileRoute("/_main/reports")({
  component: () => <GuardedPage module="Reportes"><ReportsPage /></GuardedPage>,
});
