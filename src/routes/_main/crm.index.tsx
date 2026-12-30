import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CRMPage = lazy(() => import("@/features/crm/pages/CRMPage"));

export const Route = createFileRoute("/_main/crm/")({
  component: () => <GuardedPage module="CRM / Prospectos"><CRMPage /></GuardedPage>,
});
