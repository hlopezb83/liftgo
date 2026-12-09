import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";

const FeedbackManagementPage = lazy(() => import("@/features/feedback/pages/FeedbackManagementPage"));

function GuardedRoute() {
  return (
    <RoleGuard module="Feedback">
      <Suspense fallback={<PageFallback />}>
        <FeedbackManagementPage />
      </Suspense>
    </RoleGuard>
  );
}

export const Route = createFileRoute("/_main/feedback")({
  component: GuardedRoute,
});
