import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ContractsPage = lazy(() => import("@/features/contracts/pages/ContractsPage"));

export const Route = createFileRoute("/_main/contracts/")({
  component: () => <GuardedPage module="Contratos"><ContractsPage /></GuardedPage>,
});
