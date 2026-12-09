import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useLiftgoTable } from "@/components/dataTable/v2";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { FiltersToolbar } from "@/components/filters/FiltersToolbar";
import { AddIcon, ChevronRightIcon, DocumentIcon } from "@/components/icons";
import { ListPageLayout } from "@/components/layout/ListPageLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Untranslated } from "@/components/ui/Untranslated";
import { usePageActions } from "@/contexts/pageActions";
import { useTableFilters } from "@/hooks/filters/useTableFilters";
import { useTableViewState } from "@/hooks/filters/useTableViewState";
import { useHasModuleAccess } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { RoleGuard } from "@/layouts/RoleGuard";
import { STATUS_LABELS } from "@/lib/constants";
import { toYMD } from "@/lib/date/toYMD";
import { formatDateRange, nowMty, parseDateLocal } from "@/lib/utils";
import { buildQuotesColumns } from "../components/quotesColumns";
import { isPublicoGeneral } from "../hooks/quoteDetail/useQuoteDetailData";
import { quoteQueries, type QuoteListItem } from "../hooks/useQuotes";
import { useQuotesPage } from "../hooks/useQuotesPage";
import { QUOTE_STATUS_TAB_LABELS, quoteStatusLabel as quoteLabel } from "../lib/constants";
import { formatQuoteTotal } from "../lib/quoteDisplay";

const QUOTE_STATUSES = ["draft", "sent", "accepted", "converted", "rejected", "expired", "cancelled"] as const;
type QuoteStatus = (typeof QUOTE_STATUSES)[number];
// Bug 8: pestañas-filtro con labels plurales (conjuntos), no el singular del badge.
const QUOTE_STATUS_OPTIONS = [
  { value: "all" as const, label: QUOTE_STATUS_TAB_LABELS.all },
  ...QUOTE_STATUSES.map((s) => ({ value: s, label: QUOTE_STATUS_TAB_LABELS[s] ?? s })),
];

type Quote = QuoteListItem;
const EMPTY_QUOTES: Quote[] = [];
const QUOTE_COLUMNS = buildQuotesColumns<Quote>();
const QUOTE_FACETS = {
  q: { type: "text" as const, fields: ["quote_number", "customer_name"] as (keyof Quote)[] },
  status: { type: "enum" as const, field: "status" as keyof Quote, options: ["all", ...QUOTE_STATUSES] as const },
};

export default function QuotesPage() {
  const navigate = useNavigateTransition();
  const canWrite = useHasModuleAccess("Cotizaciones", "full");
  const { values, set, reset, hasActive } = useTableFilters<Quote, typeof QUOTE_FACETS>({
    mode: "server",
    facets: QUOTE_FACETS,
  });

  const tableViewState = useTableViewState();
  const { controlledPagination: pagination, controlledSorting: sorting, onControlledPaginationChange } = tableViewState;
  const { data, isLoading, isError, error, refetch } = useQuotesPage({
    search: values.q, status: values.status, ...pagination, sorting,
  });
  useEffect(() => {
    if (data && data.pageIndex !== pagination.pageIndex) {
      onControlledPaginationChange({ ...pagination, pageIndex: data.pageIndex });
    }
  }, [data, pagination, onControlledPaginationChange]);
  usePageActions({
    onNew: canWrite ? () => navigate("/quotes/new") : undefined,
    onRefresh: refetch,
    newLabel: canWrite ? "Nueva cotización" : undefined,
  });
  const table = useLiftgoTable<Quote>({
    ...tableViewState,
    data: data?.items ?? EMPTY_QUOTES,
    pageCount: Math.ceil((data?.totalCount ?? 0) / pagination.pageSize),
    manualSorting: true,
    columns: QUOTE_COLUMNS,
    getRowId: (q) => q.id,
  });

  return (
    <ListPageLayout
      onRefresh={refetch}
      title="Cotizaciones"
      subtitle="Crea y administra cotizaciones para clientes"
      actions={
        <RoleGuard module="Cotizaciones" minAccess="full" fallback={null}>
          <Button asChild size="sm">
            <Link to="/quotes/new"><AddIcon className="h-4 w-4 mr-1" />Nueva cotización</Link>
          </Button>
        </RoleGuard>
      }
      rowCount={data?.totalCount}
      totalCount={data?.totalCount}
      search={
        <FiltersToolbar.Search
          value={values.q}
          onChange={(v) => set("q", v)}
          placeholder="Buscar cotizaciones…"
          className="w-full sm:min-w-64 sm:max-w-[45rem]"
        />
      }
      filters={
        <div className="space-y-3">
          <FiltersToolbar>
            <FiltersToolbar.StatusTabs
              value={values.status}
              onChange={(v) => set("status", v as QuoteStatus | "all")}
              options={QUOTE_STATUS_OPTIONS}
            />

            <FiltersToolbar.ClearAll visible={hasActive} onClick={reset} />
          </FiltersToolbar>
        </div>
      }

      isLoading={isLoading}
      isError={isError}
      error={error}
      onRetry={() => { void refetch(); }}
      table={table}
      rowAction={{ columnId: "quote_number", label: (q) => `Ver cotización ${q.quote_number}`, to: (q) => `/quotes/${q.id}` }}
      onRowClick={(q) => navigate(`/quotes/${q.id}`)}
      onRowPrefetch={(q) => quoteQueries.detail(q.id)}
      hasActiveFilters={hasActive}
      activeFilterLabels={values.status !== "all" ? [`Estado: ${QUOTE_STATUS_TAB_LABELS[values.status] ?? values.status}`] : []}
      onClearFilters={reset}
      emptyIcon={DocumentIcon}
      emptyMessage="No hay cotizaciones aún"
      emptyActionLabel={canWrite ? "Nueva cotización" : undefined}
      onEmptyAction={canWrite ? () => navigate("/quotes/new") : undefined}
      skeletonColumns={7}
      mobileCardRender={(q) => {
        // R7 Bloque 19b: reutilizamos el cálculo de vencida en la vista móvil.
        const validUntil = q.valid_until ? parseDateLocal(q.valid_until) : null;
        // FIX B4: `new Date()` usaba el reloj/TZ del navegador; con un equipo mal
        // configurado la cotización se veía vencida un día antes. `nowMty()` fija
        // el "hoy" del negocio (America/Monterrey).
        const today = parseDateLocal(toYMD(nowMty()));
        const isExpired = q.status === "sent" && !!validUntil && !!today && validUntil.getTime() < today.getTime();
        return (
          <Link
            to="/quotes/$id"
            params={{ id: q.id }}
            aria-label={`Ver cotización ${q.quote_number}${q.customer_name ? ` de ${q.customer_name}` : ""}`}
            className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card className="active:scale-[0.98] transition-transform">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Untranslated className="font-mono font-semibold text-sm truncate">{q.quote_number}</Untranslated>
                    <Badge variant={q.quote_type === "sale" ? "default" : "secondary"} className="text-3xs px-1.5 py-0 shrink-0">
                      {STATUS_LABELS[q.quote_type || "rental"] || "Renta"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={q.status} label={quoteLabel(q.status)} />
                    {/* R14-FE-02/06: mismo lenguaje de badge (punto) que el resto de estados. */}
                    {isExpired && <StatusBadge status="expired" label="Vencida" />}
                  </div>
                </div>
                <p className={`text-sm truncate ${q.customer_name && isPublicoGeneral(q.customer_name) ? "text-muted-foreground italic" : "text-muted-foreground"}`}>{q.customer_name ? <Untranslated>{q.customer_name}</Untranslated> : "Sin cliente"}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t">
                  <span className="text-xs text-muted-foreground">{formatDateRange(q.start_date, q.end_date)}</span>
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatQuoteTotal(q)}</span>
                    <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        );
      }}
    />
  );
}
