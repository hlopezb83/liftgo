import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ActivityPage = lazy(() => import("@/features/audit/pages/ActivityPage"));

export const Route = createFileRoute("/_main/activity")({
  component: () => <GuardedPage module="Auditoría"><ActivityPage /></GuardedPage>,
});
