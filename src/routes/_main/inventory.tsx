import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const InventoryPage = lazy(() => import("@/features/inventory/pages/InventoryPage"));

export const Route = createFileRoute("/_main/inventory")({
  component: () => <GuardedPage module="Refacciones"><InventoryPage /></GuardedPage>,
});
