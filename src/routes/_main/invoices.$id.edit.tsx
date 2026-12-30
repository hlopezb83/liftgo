import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const InvoiceForm = lazy(() => import("@/features/invoices/pages/InvoiceForm"));

export const Route = createFileRoute("/_main/invoices/$id/edit")({
  component: () => <GuardedPage module="Facturas" minAccess="full"><InvoiceForm /></GuardedPage>,
});
