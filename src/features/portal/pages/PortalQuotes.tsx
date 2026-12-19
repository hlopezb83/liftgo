import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { TablePagination } from "@/components/feedback/TablePagination";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { usePortalQuotesPage } from "../hooks/usePortalExtras";
import { quoteStatusLabel } from "../lib/quoteStatus";
import type { PortalQuoteListRow } from "../lib/queryKeys";

type Quote = PortalQuoteListRow;

const PAGE_SIZE = 25;
const EMPTY_QUOTES: Quote[] = [];

const PORTAL_QUOTE_COLUMNS: ColumnDef<Quote>[] = [
  { id: "quote_number", header: "Cotización #", accessorKey: "quote_number",
    cell: ({ row }) => <span className="font-medium">{row.original.quote_number}</span> },
  { id: "created_at", header: "Fecha", accessorKey: "created_at", meta: { kind: "date" },
    cell: ({ row }) => formatDateMty(row.original.created_at) },
  { id: "valid_until", header: "Válida hasta", accessorKey: "valid_until", meta: { kind: "date" },
    cell: ({ row }) => row.original.valid_until ? formatDateMty(row.original.valid_until) : "—" },
  { id: "total", header: "Total", accessorFn: (q) => Number(q.total), meta: { kind: "money" },
    cell: ({ row }) => <span className="font-mono">{formatCurrencyWithCode(Number(row.original.total), row.original.currency ?? "MXN")}</span> },
  { id: "status", header: "Estado", accessorKey: "status", meta: { kind: "badge" },
    cell: ({ row }) => <StatusBadge status={row.original.status} label={quoteStatusLabel(row.original.status)} /> },
];

export default function PortalQuotes() {
  const [page, setPage] = useState(1);
  const { data: result, isLoading, isError, error, refetch } = usePortalQuotesPage(page, PAGE_SIZE);
  const data = result?.rows ?? EMPTY_QUOTES;
  const totalPages = Math.max(1, Math.ceil((result?.totalCount ?? 0) / PAGE_SIZE));
  const navigate = useNavigateTransition();
  const isMobile = useIsMobile();

  const table = useLiftgoTable<Quote>({
    data,
    columns: PORTAL_QUOTE_COLUMNS,
    getRowId: (q) => q.id,
    initialSorting: [{ id: "created_at", desc: true }],
    enableSorting: false,
    paginated: false,
  });

  if (isLoading) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Mis Cotizaciones" />
        <TableSkeleton rows={6} columnCount={5} />
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Mis Cotizaciones" />
        <QueryErrorState entity="tus cotizaciones" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="wide">
      <PageHeader title="Mis Cotizaciones" />
      {isMobile ? (
        <div className="space-y-4">
          <MobileCardList
            items={data}
            keyExtractor={(q) => q.id}
            emptyMessage="Aún no tienes cotizaciones. Cuando solicites una cotización aparecerá aquí; contáctanos para cotizar tu próximo montacargas."
            renderCard={(q) => (
              <Link
                to="/portal/quotes/$id"
                params={{ id: q.id }}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card className="active:bg-accent/40">
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{q.quote_number}</span>
                      <StatusBadge status={q.status} label={quoteStatusLabel(q.status)} />
                    </div>
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>{formatDateMty(q.created_at)}</span>
                      <span className="tabular-nums font-semibold text-foreground">
                        {formatCurrencyWithCode(Number(q.total), q.currency ?? "MXN")}
                      </span>
                    </div>
                    {q.valid_until ? (
                      <div className="text-xs text-muted-foreground">
                        Válida hasta: {formatDateMty(q.valid_until)}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </Link>
            )}
          />
          {totalPages > 1 && (
            <div className="border-t px-4">
              <TablePagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardHeader><CardTitle className="text-base">Todas las cotizaciones</CardTitle></CardHeader>
          <CardContent className="p-0">
            <DataTableV2
              table={table}
              emptyMessage="Aún no tienes cotizaciones. Cuando solicites una cotización aparecerá aquí; contáctanos para cotizar tu próximo montacargas."
              rowAction={{ columnId: "quote_number", label: (q) => `Ver cotización ${q.quote_number}`, to: (q) => `/portal/quotes/${q.id}` }}
              onRowClick={(q) => navigate(`/portal/quotes/${q.id}`)}
            />
            {totalPages > 1 && (
              <div className="border-t px-4">
                <TablePagination page={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
