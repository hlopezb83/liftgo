import { useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useId, useState, type ComponentProps } from "react";
import { KpiTile } from "@/components/domain/KpiTile";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { TablePagination } from "@/components/feedback/TablePagination";
import { DownloadIcon, ExpenseIcon, InvoiceIcon, SuccessIcon } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerSummary } from "@/features/customers";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { buildUpdatedSearchHref, parsePortalStatementSearch } from "@/lib/navigation/pageSearchSchemas";
import { notifyError } from "@/lib/ui/appFeedback";
import { PortalInvoicesTable } from "../components/statement/PortalInvoicesTable";
import { usePortalCustomer, usePortalInvoicesPage } from "../hooks/useCustomerPortal";
import { buildStatementRows } from "../lib/statementRows";

const PAGE_SIZE = 25;

interface StatementTotals {
  invoiced: number;
  paid: number;
  balance: number;
  fxMissingCount: number;
}

function buildStatementTotals(
  rawTotals: {
    total_invoiced?: number | string | null;
    total_paid?: number | string | null;
    outstanding_revenue?: number | string | null;
    fx_missing_count?: number | string | null;
  } | undefined,
): StatementTotals {
  return {
    invoiced: Number(rawTotals?.total_invoiced ?? 0),
    paid: Number(rawTotals?.total_paid ?? 0),
    balance: Number(rawTotals?.outstanding_revenue ?? 0),
    fxMissingCount: Number(rawTotals?.fx_missing_count ?? 0),
  };
}

function StatementSummaryCards({ totals }: { totals: StatementTotals }) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiTile
          label="Facturado total"
          value={formatCurrency(totals.invoiced)}
          valueSize="lg"
          icon={InvoiceIcon}
          iconColor="text-info"
        />
        <KpiTile
          label="Pagado total"
          value={<span className="text-success">{formatCurrency(totals.paid)}</span>}
          valueSize="lg"
          icon={SuccessIcon}
          iconColor="text-success"
        />
        <KpiTile
          label="Saldo pendiente"
          value={
            <span className={totals.balance > 0 ? "text-destructive" : undefined}>
              {formatCurrency(totals.balance)}
            </span>
          }
          valueSize="lg"
          icon={ExpenseIcon}
          iconColor={totals.balance > 0 ? "text-destructive" : "text-success"}
        />
      </div>

      {totals.fxMissingCount > 0 && (
        <p className="text-xs text-muted-foreground">
          Los totales no incluyen {totals.fxMissingCount} {totals.fxMissingCount === 1 ? "factura" : "facturas"} en moneda extranjera sin tipo de cambio registrado.
        </p>
      )}
    </>
  );
}

interface DownloadActionProps {
  disabled: boolean;
  withoutInvoices: boolean;
  onDownload: () => void;
}

function StatementDownloadAction({ disabled, withoutInvoices, onDownload }: DownloadActionProps) {
  const disabledPdfHintId = useId();
  return (
    <div className="flex flex-col items-start gap-1 no-print">
      <Button
        variant="outline"
        onClick={onDownload}
        disabled={disabled}
        aria-describedby={withoutInvoices ? disabledPdfHintId : undefined}
      >
        <DownloadIcon className="h-4 w-4 mr-2" /> Descargar PDF
      </Button>
      {withoutInvoices && (
        <p id={disabledPdfHintId} className="text-xs text-muted-foreground">
          El PDF estará disponible cuando tengas facturas.
        </p>
      )}
    </div>
  );
}

interface InvoicesCardProps {
  rows: ComponentProps<typeof PortalInvoicesTable>["rows"];
  onlyBalance: boolean;
  expanded: Record<string, boolean>;
  page: number;
  totalPages: number;
  onOnlyBalanceChange: (checked: boolean) => void;
  onToggleRow: (id: string) => void;
  onPageChange: (next: number) => void;
}

function StatementInvoicesCard({
  rows,
  onlyBalance,
  expanded,
  page,
  totalPages,
  onOnlyBalanceChange,
  onToggleRow,
  onPageChange,
}: InvoicesCardProps) {
  const onlyBalanceId = useId();
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Facturas</CardTitle>
        <div className="flex items-center gap-2 no-print">
          <Checkbox
            id={onlyBalanceId}
            checked={onlyBalance}
            onCheckedChange={(v) => onOnlyBalanceChange(v === true)}
          />
          <Label htmlFor={onlyBalanceId} className="text-sm cursor-pointer">Solo con saldo</Label>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <PortalInvoicesTable
          rows={rows}
          onlyBalance={onlyBalance}
          expanded={expanded}
          onToggle={onToggleRow}
        />
      </CardContent>
      {totalPages > 1 && (
        <div className="border-t px-4">
          <TablePagination
            page={page}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </Card>
  );
}

function computeStatementPageState<T extends NonNullable<Parameters<typeof buildStatementRows>[0]>[number]>(
  invoicePage: { rows: T[]; totalCount?: number } | undefined,
  page: number,
  isLoading: boolean,
  isError: boolean,
) {
  const rows = buildStatementRows(invoicePage?.rows, []);
  const totalPages = Math.max(1, Math.ceil((invoicePage?.totalCount ?? 0) / PAGE_SIZE));
  // Una página aún sin respuesta no confirma que el resultado se haya reducido.
  const effectivePage = !isLoading && !isError && invoicePage ? Math.min(page, totalPages) : page;
  return { rows, totalPages, effectivePage };
}

async function downloadCustomerStatementPdf(
  customer: { id: string } & Parameters<typeof import("@/lib/pdf/customerStatement")["exportCustomerStatementPdf"]>[0]["customer"],
  summary: Parameters<typeof import("@/lib/pdf/customerStatement")["exportCustomerStatementPdf"]>[0]["summary"],
) {
  try {
    // Lazy: keep @react-pdf/renderer out of the initial bundle.
    const { exportCustomerStatementPdf } = await import("@/lib/pdf/customerStatement");
    await exportCustomerStatementPdf({ customer, summary });
  } catch (e: unknown) {
    notifyError({
      error: e,
      title: "No se pudo generar el PDF",
      phase: "exportCustomerStatementPdf",
      context: { customer_id: customer.id },
    });
  }
}

// La página compone tres consultas independientes para no ocultar fallos del
// resumen, cliente o facturas detrás de un estado parcial engañoso.
export default function PortalStatement() {
  const navigate = useNavigateTransition();
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;
  const { page, onlyBalance } = parsePortalStatementSearch(rawSearch);
  const { data: customer, isLoading: cl, isError: ce, error: cErr, refetch: rc } = usePortalCustomer();
  const { data: invoicePage, isLoading: il, isError: ie, error: iErr, refetch: ri } =
    usePortalInvoicesPage(page, PAGE_SIZE, onlyBalance);
  const {
    data: summary,
    isLoading: sl,
    isError: se,
    error: sErr,
    refetch: rs,
  } = useCustomerSummary(customer?.id);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const withoutInvoices = summary?.invoices.length === 0;
  const { rows, totalPages, effectivePage } = computeStatementPageState(invoicePage, page, il, ie);
  const updateSearch = (updates: Record<string, string | undefined>) => {
    navigate(buildUpdatedSearchHref(rawSearch, updates), { replace: true });
  };
  const syncEffectivePage = useEffectEvent((targetPage: number) => {
    updateSearch({ page: targetPage > 1 ? String(targetPage) : undefined });
  });
  useEffect(() => {
    if (effectivePage !== page) syncEffectivePage(effectivePage);
  }, [effectivePage, page]);
  const isLoading = cl || il || sl;
  const isError = ce || ie || se;

  if (isLoading) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Estado de Cuenta" />
        <Skeleton className="h-96" />
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Estado de Cuenta" />
        <QueryErrorState
          entity="tu estado de cuenta"
          error={cErr ?? iErr ?? sErr}
          onRetry={() => {
            void rc();
            void ri();
            void rs();
          }}
        />
      </PageContainer>
    );
  }

  // La tabla se pagina en servidor y los pagos se cargan sólo al expandir una
  // factura. Los KPI vienen del resumen autoritativo completo, no de la página.
  const totals = buildStatementTotals(summary?.totals);

  const handleDownload = () => {
    if (customer && summary) void downloadCustomerStatementPdf(customer, summary);
  };

  return (
    <PageContainer maxWidth="wide">
      <PageHeader
        title="Estado de Cuenta"
        actions={
          <StatementDownloadAction
            disabled={!summary || !customer || withoutInvoices}
            withoutInvoices={withoutInvoices}
            onDownload={handleDownload}
          />
        }
      />

      <StatementSummaryCards totals={totals} />

      <StatementInvoicesCard
        rows={rows}
        onlyBalance={onlyBalance}
        expanded={expanded}
        page={effectivePage}
        totalPages={totalPages}
        onOnlyBalanceChange={(checked) => {
          setExpanded({});
          updateSearch({
            onlyBalance: checked ? "true" : undefined,
            page: undefined,
          });
        }}
        onToggleRow={(id) => setExpanded((s) => ({ ...s, [id]: !s[id] }))}
        onPageChange={(next) => {
          setExpanded({});
          updateSearch({ page: next > 1 ? String(next) : undefined });
        }}
      />
    </PageContainer>
  );
}
