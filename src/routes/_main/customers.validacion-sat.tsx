import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";
import { validateSatValidationSearch } from "@/lib/navigation/pageSearchSchemas";

const CustomersSatValidationPage = lazy(() => import("@/features/customers/pages/CustomersSatValidationPage"));

export const Route = createFileRoute("/_main/customers/validacion-sat")({
  validateSearch: validateSatValidationSearch,
  component: () => <GuardedPage module="Clientes" minAccess="full"><CustomersSatValidationPage /></GuardedPage>,
});
