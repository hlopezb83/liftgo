import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const QuoteForm = lazy(() => import("@/features/quotes/pages/QuoteForm"));

export const Route = createFileRoute("/_main/quotes/new")({
  component: () => <GuardedPage module="Cotizaciones" minAccess="full"><QuoteForm /></GuardedPage>,
});
