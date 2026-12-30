import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const FleetPage = lazy(() => import("@/features/fleet/pages/FleetPage"));

export const Route = createFileRoute("/_main/fleet/")({
  component: () => <GuardedPage module="Flota"><FleetPage /></GuardedPage>,
});
