import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const InvoiceDetail = lazy(() => import("@/features/invoices/pages/InvoiceDetail"));

export const Route = createFileRoute("/_main/invoices/$id/")({
  component: () => <GuardedPage module="Facturas"><InvoiceDetail /></GuardedPage>,
});
