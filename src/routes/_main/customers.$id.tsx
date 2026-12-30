import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CustomerDetailPage = lazy(() => import("@/features/customers/pages/CustomerDetailPage"));

export const Route = createFileRoute("/_main/customers/$id")({
  component: () => <GuardedPage module="Clientes"><CustomerDetailPage /></GuardedPage>,
});
