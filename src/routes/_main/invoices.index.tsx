import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const InvoicesPage = lazy(() => import("@/features/invoices/pages/InvoicesPage"));

export const Route = createFileRoute("/_main/invoices/")({
  component: () => <GuardedPage module="Facturas"><InvoicesPage /></GuardedPage>,
});
