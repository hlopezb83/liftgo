import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const MrrDetailPage = lazy(() => import("@/features/dashboard/pages/MrrDetailPage"));

export const Route = createFileRoute("/_main/mrr")({
  component: () => <GuardedPage module="MRR"><MrrDetailPage /></GuardedPage>,
});
