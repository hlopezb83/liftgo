import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ForkliftForm = lazy(() => import("@/features/fleet/pages/ForkliftForm"));

export const Route = createFileRoute("/_main/fleet/$id/edit")({
  component: () => <GuardedPage module="Flota" minAccess="full"><ForkliftForm /></GuardedPage>,
});
