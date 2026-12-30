import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const DeliveryDetail = lazy(() => import("@/features/deliveries/pages/DeliveryDetail"));

export const Route = createFileRoute("/_main/deliveries/$id")({
  component: () => <GuardedPage module="Entregas"><DeliveryDetail /></GuardedPage>,
});
