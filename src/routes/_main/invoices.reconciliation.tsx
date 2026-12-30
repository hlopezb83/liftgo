import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const InvoicesReconciliation = lazy(() => import("@/features/invoices/pages/InvoicesReconciliation"));

export const Route = createFileRoute("/_main/invoices/reconciliation")({
  component: () => <GuardedPage module="Facturas"><InvoicesReconciliation /></GuardedPage>,
});
