import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ReturnInspectionDetail = lazy(() => import("@/features/returns/pages/ReturnInspectionDetail"));

export const Route = createFileRoute("/_main/returns/$id")({
  component: () => <GuardedPage module="Entregas"><ReturnInspectionDetail /></GuardedPage>,
});
