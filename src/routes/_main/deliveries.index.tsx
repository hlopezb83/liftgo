import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const DeliveriesPage = lazy(() => import("@/features/deliveries/pages/DeliveriesPage"));

export const Route = createFileRoute("/_main/deliveries/")({
  component: () => <GuardedPage module="Entregas"><DeliveriesPage /></GuardedPage>,
});
