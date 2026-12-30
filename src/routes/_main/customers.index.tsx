import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const CustomersPage = lazy(() => import("@/features/customers/pages/CustomersPage"));

export const Route = createFileRoute("/_main/customers/")({
  component: () => <GuardedPage module="Clientes"><CustomersPage /></GuardedPage>,
});
