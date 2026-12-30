import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ContractDetail = lazy(() => import("@/features/contracts/pages/ContractDetail"));

export const Route = createFileRoute("/_main/contracts/$id/")({
  component: () => <GuardedPage module="Contratos"><ContractDetail /></GuardedPage>,
});
