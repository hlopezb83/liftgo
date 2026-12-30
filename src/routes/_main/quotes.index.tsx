import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const QuotesPage = lazy(() => import("@/features/quotes/pages/QuotesPage"));

export const Route = createFileRoute("/_main/quotes/")({
  component: () => <GuardedPage module="Cotizaciones"><QuotesPage /></GuardedPage>,
});
