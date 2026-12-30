import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const PendingReturnsPage = lazy(() => import("@/features/returns/pages/PendingReturnsPage"));

export const Route = createFileRoute("/_main/returns/pending")({
  component: () => <GuardedPage module="Entregas"><PendingReturnsPage /></GuardedPage>,
});
