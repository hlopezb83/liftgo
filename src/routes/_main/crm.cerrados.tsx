import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CRMClosedPage = lazy(() => import("@/features/crm/pages/CRMClosedPage"));

export const Route = createFileRoute("/_main/crm/cerrados")({
  component: () => <GuardedPage module="CRM / Prospectos"><CRMClosedPage /></GuardedPage>,
});
