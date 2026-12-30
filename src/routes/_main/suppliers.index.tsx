import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const SuppliersPage = lazy(() => import("@/features/suppliers/pages/SuppliersPage"));

export const Route = createFileRoute("/_main/suppliers/")({
  component: () => <GuardedPage module="Proveedores"><SuppliersPage /></GuardedPage>,
});
