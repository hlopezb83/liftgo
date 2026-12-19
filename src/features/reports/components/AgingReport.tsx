import { useMemo, useState } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { DownloadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useInvoicesWithBalance } from "@/features/invoices";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { exportToCsv } from "@/lib/exportCsv";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { sumMoney } from "@/lib/money";
import { notifyError } from "@/lib/ui/appFeedback";
import {
  AGING_STATUSES,
  computeAgingBucketTotals,
  computeAgingVisibleSummary,
  getOverdueCutoffYmd,
  normalizeOverdueInvoices,
  type AgingInvoiceRow as NormalizedAgingInvoiceRow,
} from "../lib/arAgingMath";
import { AgingBucketCards } from "./drilldown/AgingBucketCards";


interface AgingReportProps {
  startDate: Date;
  endDate: Date;
}

type RawOverdueInvoice = NonNullable<ReturnType<typeof useInvoicesWithBalance>["data"]>[number];
type AgingInvoiceRow = NormalizedAgingInvoiceRow<RawOverdueInvoice>;

const AGING_COLUMNS: ColumnDef<AgingInvoiceRow>[] = [
  { id: "invoice_number", header: "Factura", accessorKey: "invoice_number", cell: ({ row }) => <span className="font-mono font-medium">{row.original.invoice_number}</span> },
  { id: "customer_name", header: "Cliente", accessorKey: "customer_name", cell: ({ row }) => row.original.customer_name || "—" },
  { id: "total", header: "Saldo (MXN)", accessorFn: (i) => i.balance_mxn ?? -1, meta: { kind: "money" }, cell: ({ row }) => (
    row.original.balance_mxn == null
      ? <span className="text-warning-text" title="Factura en divisa sin tipo de cambio capturado">Sin T.C.</span>
      : formatCurrency(row.original.balance_mxn)
  ) },
  { id: "due_date", header: "Vencimiento", accessorKey: "due_date", cell: ({ row }) => formatDateMty(row.original.due_date) },
  { id: "days_overdue", header: "Días", accessorKey: "days_overdue", meta: { kind: "money" }, cell: ({ row }) => <span className="font-mono font-semibold text-destructive">{row.original.days_overdue}</span> },
  { id: "bucket", header: "Bucket", accessorKey: "bucket", cell: ({ row }) => `${row.original.bucket}d` },
];

export function AgingReport({ startDate: _startDate, endDate: _endDate }: AgingReportProps) {
  const navigate = useNavigateTransition();
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);
  const yesterdayYmd = getOverdueCutoffYmd();

  // Vista unificada: ya viene con balance > 0 y status filtrado.
  const { data: rawOverdue, isLoading, isError, error, isFetching, refetch } = useInvoicesWithBalance({
    statuses: AGING_STATUSES,
    dueTo: yesterdayYmd,
  });

  const overdueInvoices = useMemo<AgingInvoiceRow[]>(
    () => normalizeOverdueInvoices(rawOverdue ?? []),
    [rawOverdue],
  );

  const bucketTotals = useMemo<Record<string, number>>(
    () => computeAgingBucketTotals(overdueInvoices),
    [overdueInvoices],
  );

  const grandTotal = useMemo(() => sumMoney(Object.values(bucketTotals)), [bucketTotals]);
  const { visibleInvoices, fxMissingCount, visibleTotal } = useMemo(
    () => computeAgingVisibleSummary(overdueInvoices, selectedBucket),
    [overdueInvoices, selectedBucket],
  );

  const table = useLiftgoTable<AgingInvoiceRow>({
    data: visibleInvoices,
    columns: AGING_COLUMNS,
    getRowId: (i) => i.id,
    initialSorting: [{ id: "days_overdue", desc: true }],
    paginated: true,
  });


  const handleExport = () => {
    void (async () => {
      try {
        await exportToCsv("antiguedad_cartera.csv", visibleInvoices.map((i) => ({
          Factura: i.invoice_number,
          Cliente: i.customer_name || "",
          Moneda: i.moneda || "MXN",
          "Tipo Cambio": i.moneda && i.moneda !== "MXN" ? (i.tipo_cambio ?? "") : 1,
          Total: i.total,
          Saldo: i.balance,
          "Saldo MXN": i.balance_mxn ?? "",
          "Fecha Vencimiento": i.due_date || "",
          "Días Vencida": i.days_overdue,
          Bucket: i.bucket,
          Estado: i.status,
        })));
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };


  // R22-B: cartera vencida en cero por falla de red es un dato peligroso.
  if (isError) {
    return (
      <QueryErrorState
        entity="el reporte de antigüedad de saldos"
        error={error}
        onRetry={() => { void refetch(); }}
        isRetrying={isFetching}
      />
    );
  }
  if (isLoading) return <div role="status" className="rounded-lg border p-6 text-sm text-muted-foreground">Cargando cartera vencida…</div>;

  return (
    <div className="space-y-4">
      <AgingBucketCards totals={bucketTotals} selected={selectedBucket} onSelect={setSelectedBucket} />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base">
              Detalle de cartera vencida{selectedBucket ? ` (${selectedBucket} días)` : ""} — Total: {formatCurrency(selectedBucket ? visibleTotal : grandTotal)}
            </CardTitle>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={visibleInvoices.length === 0} className="self-start shrink-0 sm:self-auto">
              <DownloadIcon className="h-4 w-4 mr-1" /> Exportar CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {fxMissingCount > 0 && (
            <p className="mb-3 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
              {fxMissingCount} factura{fxMissingCount === 1 ? "" : "s"} en divisa sin tipo de cambio
              {fxMissingCount === 1 ? " no suma" : " no suman"} a los totales en MXN. Captura el tipo de
              cambio en la factura para incluirla.
            </p>
          )}

          {visibleInvoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No hay facturas vencidas</p>
          ) : (
            <DataTableV2 table={table} rowAction={{ columnId: "invoice_number", label: (i) => `Ver factura ${i.invoice_number}`, to: (i) => `/invoices/${i.id}` }}
              onRowClick={(i) => navigate(`/invoices/${i.id}`)} />
          )}
        </CardContent>
      </Card>

    </div>
  );
}
