import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const OperationsSetupPage = lazy(() => import("@/features/operations/pages/OperationsSetupPage"));

export const Route = createFileRoute("/_main/settings/operations")({
  component: () => <GuardedPage module="Configuración"><OperationsSetupPage /></GuardedPage>,
});
