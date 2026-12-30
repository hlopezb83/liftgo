import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ForkliftDetail = lazy(() => import("@/features/fleet/pages/ForkliftDetail"));

export const Route = createFileRoute("/_main/fleet/$id/")({
  component: () => <GuardedPage module="Flota"><ForkliftDetail /></GuardedPage>,
});
