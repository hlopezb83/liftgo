import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { DownloadIcon, FileClock } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportToCsv } from "@/lib/exportCsv";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { notifyError } from "@/lib/ui/appFeedback";
import { useAgingReport } from "../hooks/useAgingReport";
import { computeAgingOverdueMetrics } from "../lib/supplierBillMath";

const COLS: { key: keyof import("../hooks/useAgingReport").AgingRow; label: string }[] = [
  { key: "current", label: "Corriente" },
  { key: "d1_30", label: "1–30 días" },
  { key: "d31_60", label: "31–60 días" },
  { key: "d61_90", label: "61–90 días" },
  { key: "d90_plus", label: "+90 días" },
  // FIX A7: columna propia para facturas sin fecha de vencimiento.
  { key: "no_due", label: "Sin vencimiento" },
];

function AgingReportKpis({ totals, isLoading }: Pick<ReturnType<typeof useAgingReport>, "totals" | "isLoading">) {
  const { overdueTotal, overduePct } = computeAgingOverdueMetrics(totals);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3" aria-busy={isLoading} role={isLoading ? "status" : undefined}>
      {isLoading && <span className="sr-only">Cargando indicadores de antigüedad de saldos…</span>}
      <Card><CardContent className="p-4">
        <p className="text-xs text-muted-foreground">Cartera total</p>
        {isLoading ? <Skeleton className="h-7 w-24" /> : <p className="text-xl font-bold tabular-nums">{formatCurrency(totals.total)}</p>}
      </CardContent></Card>
      <Card><CardContent className="p-4">
        <p className="text-xs text-muted-foreground">Corriente</p>
        {isLoading ? <Skeleton className="h-7 w-24" /> : <p className="text-xl font-bold tabular-nums text-success">{formatCurrency(totals.current)}</p>}
      </CardContent></Card>
      <Card><CardContent className="p-4">
        <p className="text-xs text-muted-foreground">Vencido</p>
        {isLoading ? <Skeleton className="h-7 w-24" /> : <p className="text-xl font-bold tabular-nums text-destructive">
          {formatCurrency(overdueTotal)}
        </p>}
      </CardContent></Card>
      <Card><CardContent className="p-4">
        <p className="text-xs text-muted-foreground">% vencido</p>
        {isLoading ? <Skeleton className="h-7 w-24" /> : <p className="text-xl font-bold tabular-nums">{overduePct.toFixed(1)}%</p>}
      </CardContent></Card>
    </div>
  );
}

function AgingEmptyState({ missingExchangeRate }: { missingExchangeRate: boolean }) {
  return missingExchangeRate
    ? <EmptyState icon={FileClock} title="No hay saldos calculables"
        subtitle="Captura el tipo de cambio en las facturas pendientes para incluirlas en el reporte." />
    : <EmptyState icon={FileClock} title="Sin saldos pendientes" subtitle="Todas las facturas están pagadas o canceladas." />;
}

export default function AgingReportPage() {
  const { rows, totals, fxMissingCount, noDueDateCount, isLoading, isError, error, refetch } = useAgingReport();

  const handleExport = () => {
    void (async () => {
      try {
        await exportToCsv(
          "antiguedad-cuentas-por-pagar.csv",
          rows.map((r) => ({
            Proveedor: r.supplierName,
            Corriente: r.current,
            "1-30": r.d1_30,
            "31-60": r.d31_60,
            "61-90": r.d61_90,
            "+90": r.d90_plus,
            "Sin vencimiento": r.no_due,
            Total: r.total,
          })),
        );
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };

  return (
    <PageContainer>
      <PageHeader
        title="Antigüedad de Saldos"
        subtitle="Saldos pendientes agrupados por proveedor y días de vencimiento"
        backHref="/cuentas-por-pagar"
        backLabel="Cuentas por pagar"
        actions={
          <Button variant="outline" onClick={handleExport} disabled={rows.length === 0 || isError}>
            <DownloadIcon className="h-4 w-4 mr-1" />Exportar CSV
          </Button>
        }
      />


      {/* M-14c: las facturas en divisa sin tipo de cambio se excluyen de los
          buckets; sin este aviso la cartera se veía menor de lo real. */}
      {!isError && fxMissingCount > 0 && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
          {fxMissingCount} factura{fxMissingCount === 1 ? "" : "s"} de proveedor en divisa sin tipo de cambio
          {fxMissingCount === 1 ? " no suma" : " no suman"} a los totales en MXN. Captura el tipo de cambio
          en la factura para incluirla en la antigüedad.
        </p>
      )}

      {/* FIX A7: las facturas sin fecha de vencimiento ya no se disfrazan de
          "Corriente"; se avisa para que se capture la fecha. */}
      {!isError && noDueDateCount > 0 && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
          {noDueDateCount} factura{noDueDateCount === 1 ? "" : "s"} de proveedor sin fecha de vencimiento
          {noDueDateCount === 1 ? " se muestra" : " se muestran"} en la columna “Sin vencimiento”. Captura la
          fecha para que entre{noDueDateCount === 1 ? "" : "n"} en la antigüedad.
        </p>
      )}

      {/* A4-02: nunca renderizar KPIs en $0 cuando la query falló (falso-cero
          financiero, mismo patrón que FE3-04 en InvoicesReconciliation). */}
      {isError ? (
        <QueryErrorState entity="el reporte de antigüedad de saldos" error={error} onRetry={() => { void refetch(); }} />
      ) : (
      <>
      <AgingReportKpis totals={totals} isLoading={isLoading} />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton columnCount={8} rows={5} /></div>
          ) : rows.length === 0 ? (
            <AgingEmptyState missingExchangeRate={fxMissingCount > 0} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proveedor</TableHead>
                  {COLS.map((c) => <TableHead key={c.key} className="text-right">{c.label}</TableHead>)}
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.supplierId}>
                    <TableCell className="font-medium">{r.supplierName}</TableCell>
                    {COLS.map((c) => (
                      <TableCell key={c.key} className="text-right font-mono">
                        {Number(r[c.key]) > 0 ? formatCurrency(Number(r[c.key])) : "—"}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-mono font-bold">{formatCurrency(r.total)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/40 font-bold">
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.current)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.d1_30)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.d31_60)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.d61_90)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.d90_plus)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.no_due)}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(totals.total)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      </>
      )}
    </PageContainer>
  );
}
