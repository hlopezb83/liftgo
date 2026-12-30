import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const DamageTrackingPage = lazy(() => import("@/features/damage/pages/DamageTrackingPage"));

export const Route = createFileRoute("/_main/damage")({
  component: () => <GuardedPage module="Daños"><DamageTrackingPage /></GuardedPage>,
});
