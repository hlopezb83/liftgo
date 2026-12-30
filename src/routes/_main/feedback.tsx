import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const FeedbackManagementPage = lazy(() => import("@/features/feedback/pages/FeedbackManagementPage"));

export const Route = createFileRoute("/_main/feedback")({
  component: () => <GuardedPage module="Feedback"><FeedbackManagementPage /></GuardedPage>,
});
