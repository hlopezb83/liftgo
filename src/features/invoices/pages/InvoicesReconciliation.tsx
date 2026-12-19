import { createClientOnlyFn } from "@tanstack/react-start";
import { startOfMonth, endOfMonth } from "date-fns";
import { useState } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { DownloadIcon, WarnIcon } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toYMD } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { notifyError } from "@/lib/ui/appFeedback";
import { nowMty } from "@/lib/utils";
import { MissingInvoiceFoliosAlert } from "../components/reconciliation/MissingInvoiceFoliosAlert";
import { ReconciliationFilterBar } from "../components/reconciliation/ReconciliationFilterBar";
import { ReconciliationTable } from "../components/reconciliation/ReconciliationTable";
import {
  useReconciliationData,
  type ReconciliationFilters,
} from "../hooks/reconciliation/useReconciliationData";
type ReconciliationRows = Parameters<typeof import("../lib/reconciliationExport").downloadReconciliationXlsx>[0];

const downloadReconciliationXlsxClient = createClientOnlyFn(async (rows: ReconciliationRows) => {
  const { downloadReconciliationXlsx } = await import("../lib/reconciliationExport");
  return downloadReconciliationXlsx(rows);
});

function defaultFilters(): ReconciliationFilters {
  const today = nowMty();
  return {
    from: toYMD(startOfMonth(today)),
    to: toYMD(endOfMonth(today)),
    fiscalState: "all",
    env: "all",
  };
}

type ReconciliationSummary = NonNullable<
  ReturnType<typeof useReconciliationData>["data"]
>["summary"];

function buildKpis(summary: ReconciliationSummary | undefined): { label: string; value: string }[] {
  return [
    { label: "Total timbrado (producción, MXN)", value: formatCurrency(summary?.totalStampedLive ?? 0) },
    { label: "Timbradas", value: String(summary?.countStamped ?? 0) },
    { label: "Canceladas", value: String(summary?.countCancelled ?? 0) },
    { label: "Borradores", value: String(summary?.countDraft ?? 0) },
  ];
}


export default function InvoicesReconciliation() {
  const [filters, setFilters] = useState<ReconciliationFilters>(defaultFilters);
  const [isExporting, setIsExporting] = useState(false);
  const { data, isLoading, isError, error, refetch } = useReconciliationData(filters);

  const rows = data?.rows ?? [];
  const summary = data?.summary;
  // A3-03: validación inline del rango — la query con from>to devuelve
  // vacío y el usuario creía que no había facturas en el periodo.
  const invalidRange = filters.from !== "" && filters.to !== "" && filters.from > filters.to;

  const kpis = buildKpis(summary);


  return (
    <PageContainer maxWidth="wide">
      <PageHeader
        title="Conciliación de facturas"
        subtitle="Cruce entre folio interno LiftGo, ID de Facturapi y UUID SAT."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              if (isExporting) return;
              setIsExporting(true);
              void downloadReconciliationXlsxClient(rows)
                .catch((err: unknown) => {
                  notifyError({ title: "No se pudo exportar el XLSX", error: err });
                })
                .finally(() => {
                  setIsExporting(false);
                });
            }}
            disabled={rows.length === 0 || isError || isExporting}
          >
            <DownloadIcon className="h-4 w-4 mr-2" /> {isExporting ? "Exportando…" : "Exportar XLSX"}
          </Button>
        }
      />

      <ReconciliationFilterBar filters={filters} invalidRange={invalidRange} onChange={setFilters} />

      {isError ? (
        <QueryErrorState
          entity="la conciliación de facturas"
          error={error}
          onRetry={() => { void refetch(); }}
        />
      ) : (
      <>
      {/* V04: la etiqueta reserva la altura de 2 líneas para que los valores
          arranquen a la misma altura entre tarjetas (desfase de 16px). */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <Card key={k.label} className="h-full">
            <CardContent className="py-3">
              <p className="text-xs text-muted-foreground leading-tight min-h-[2.5em] [overflow-wrap:anywhere]">{k.label}</p>
              <p className="text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {summary && summary.countStampedMissingFx > 0 && (
        <Alert variant="warning">
          <WarnIcon className="h-4 w-4" />
          <AlertDescription>
            {summary.countStampedMissingFx === 1
              ? "1 factura timbrada sin tipo de cambio fue excluida del total timbrado (MXN). Captura el tipo de cambio para incluirla."
              : `${summary.countStampedMissingFx} facturas timbradas sin tipo de cambio fueron excluidas del total timbrado (MXN). Captura el tipo de cambio para incluirlas.`}
          </AlertDescription>
        </Alert>
      )}

      {summary && (
        <MissingInvoiceFoliosAlert
          count={summary.missingFolioCount}
          preview={summary.missingFolioPreview}
        />
      )}

      <Card>
        <CardContent className="p-0">
          <ReconciliationTable rows={rows} isLoading={isLoading} />
        </CardContent>
      </Card>
      </>
      )}

    </PageContainer>
  );
}
