import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { DownloadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { exportToCsv } from "@/lib/exportCsv";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency, formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { notifyError } from "@/lib/ui/appFeedback";
import { invoiceNetMxn, invoiceTotalMxn, type DrilldownInvoice } from "../../lib/drilldown";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  monthLabel: string | null;
  invoiced: number;
  paid: number;
  invoices: DrilldownInvoice[];
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  isRetrying: boolean;
  onRetry: () => void;
  returnTo?: string;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-3xs uppercase text-muted-foreground">{label}</p>
      <p className="tabular-nums font-bold">{value}</p>
    </div>
  );
}

function InvoiceAmount({ invoice }: { invoice: DrilldownInvoice }) {
  const netMxn = invoiceNetMxn(invoice);
  const credit = Number(invoice.credited_mxn ?? 0);
  return (
    <div className="ml-auto min-w-0 text-right">
      <p className="font-mono font-bold">
        {netMxn === null ? formatCurrencyWithCode(Number(invoice.total), invoice.moneda ?? "MXN") : formatCurrency(netMxn)}
      </p>
      {netMxn === null && (
        <p className="max-w-40 whitespace-normal text-3xs text-muted-foreground">Sin tipo de cambio · no incluido en el total MXN</p>
      )}
      {netMxn !== null && credit > 0 && (
        <p className="text-3xs text-muted-foreground">
          Bruto {formatCurrency(invoiceTotalMxn(invoice))} − NC {formatCurrency(credit)}
        </p>
      )}
    </div>
  );
}

export function RevenueMonthDetailSheet({
  open, onOpenChange, monthLabel, invoiced, paid, invoices,
  isLoading, isError, error, isRetrying, onRetry, returnTo,
}: Props) {
  const navigate = useNavigateTransition();

  const go = (id: string) => {
    onOpenChange(false);
    navigate(`/invoices/${id}`, { state: { reportInvoiceBackTo: returnTo } });
  };

  const handleExport = () => {
    void (async () => {
      try {
        await exportToCsv(`ingresos-${monthLabel ?? "mes"}.csv`, invoices.map((i) => ({
          Factura: i.invoice_number,
          Cliente: i.customer_name || "",
          Emisión: i.issued_at,
          Moneda: i.moneda || "MXN",
          "Tipo Cambio": i.moneda && i.moneda !== "MXN" ? (i.tipo_cambio ?? "") : 1,
          "Total bruto": i.total,
          "Total bruto MXN": invoiceTotalMxn(i) ?? "",
          "Notas de crédito MXN": Number(i.credited_mxn ?? 0),
          "Facturado neto MXN": invoiceNetMxn(i) ?? "",
          Estado: i.status,
        })));
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full max-w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {monthLabel} <span className="text-muted-foreground font-normal text-sm">— facturas del mes</span>
          </SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Facturado" value={formatCurrency(invoiced)} />
            <Stat label="Pagado" value={formatCurrency(paid)} />
            <Stat label="Facturas" value={isLoading || isError ? "—" : String(invoices.length)} />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Detalle {isLoading || isError ? "" : `(${invoices.length})`}</h3>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={isLoading || isError || invoices.length === 0}>
              <DownloadIcon className="h-4 w-4 mr-1" /> Exportar CSV
            </Button>
          </div>
          {isError ? (
            <QueryErrorState entity="el detalle de ingresos" error={error} onRetry={onRetry} isRetrying={isRetrying} />
          ) : isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">Cargando facturas del mes…</p>
          ) : invoices.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">Sin facturas en el mes</p>
          ) : (
            <ul className="space-y-1">
              {invoices.map((inv) => (
                <li key={inv.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => go(inv.id)}
                    className="w-full h-auto flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 text-left rounded-md border p-2 text-xs font-normal"
                  >
                    <div className="min-w-0 w-full sm:w-auto">
                      <p className="font-medium">{inv.invoice_number}</p>
                      <p className="text-muted-foreground whitespace-normal break-words">
                        {inv.customer_name || "—"} · {formatDateMty(inv.issued_at)}
                        {inv.moneda && inv.moneda !== "MXN" ? ` · ${inv.moneda}` : ""}
                      </p>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:shrink-0">
                      <StatusBadge status={inv.status} />
                      <InvoiceAmount invoice={inv} />
                    </div>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
