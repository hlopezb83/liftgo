import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const ContractForm = lazy(() => import("@/features/contracts/pages/ContractForm"));

export const Route = createFileRoute("/_main/contracts/$id/edit")({
  component: () => <GuardedPage module="Contratos" minAccess="full"><ContractForm /></GuardedPage>,
});
