import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, type ReactElement } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RoleGuard } from "@/layouts/RoleGuard";
import { validateBankReconciliationSearch } from "@/lib/navigation/pageSearchSchemas";

const BankReconciliationPage = lazy(() => import("@/features/bank-reconciliation/pages/BankReconciliationPage"));

// Guards declarativos preservados de la config de rutas Classic
// (mismo patrón que wrapWithGuards en el router previo).
const module = "Conciliación Bancaria";
const minAccess: "read" | "full" | undefined = undefined;

function GuardedRoute() {
  let element: ReactElement = (
    <Suspense fallback={<PageFallback />}>
      <BankReconciliationPage />
    </Suspense>
  );
  if (module) element = <RoleGuard module={module} minAccess={minAccess ?? "read"}>{element}</RoleGuard>;
  return element;
}

export const Route = createFileRoute("/_main/conciliacion-bancaria/")({
  validateSearch: validateBankReconciliationSearch,
  component: GuardedRoute,
});
