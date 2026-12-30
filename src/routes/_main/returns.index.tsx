import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ReturnInspectionPage = lazy(() => import("@/features/returns/pages/ReturnInspectionPage"));

export const Route = createFileRoute("/_main/returns/")({
  component: () => <GuardedPage module="Entregas"><ReturnInspectionPage /></GuardedPage>,
});
