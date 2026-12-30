import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const AuditTrailPage = lazy(() => import("@/features/audit/pages/AuditTrailPage"));

export const Route = createFileRoute("/_main/audit")({
  component: () => <GuardedPage module="Auditoría"><AuditTrailPage /></GuardedPage>,
});
