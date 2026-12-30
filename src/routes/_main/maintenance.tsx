import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const MaintenancePage = lazy(() => import("@/features/maintenance/pages/MaintenancePage"));

export const Route = createFileRoute("/_main/maintenance")({
  component: () => <GuardedPage module="Mantenimiento"><MaintenancePage /></GuardedPage>,
});
