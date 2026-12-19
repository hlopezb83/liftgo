import { BlockedActionButton } from "@/components/feedback/BlockedActionButton";
import { BlockedActionNotice } from "@/components/feedback/BlockedActionNotice";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { describeBusinessBlock, type BusinessBlock } from "@/lib/rules/businessBlocks";
import { computeInvoiceTotals } from "../lib/PortalInvoicePayment.helpers";
import { ReportTransferDialog } from "./ReportTransferDialog";
import { StpTransferCard } from "./StpTransferCard";
import type {
  PortalInvoiceRow,
  PortalPaymentRow,
  usePortalCustomer,
} from "../hooks/useCustomerPortal";

export type Intent = {
  id: string;
  transfer_date: string;
  amount: number | string;
  tracking_key: string | null;
  status: string;
  review_notes?: string | null;
};

const intentStatusLabel = (status: string) =>
  status === "pending_review" ? "En revisión" : status === "approved" ? "Aprobado" : "Rechazado";

export function PortalIntentsTable({ intents }: { intents: Intent[] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Reportes anteriores</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Monto</TableHead>
              <TableHead>Rastreo</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Motivo de rechazo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {intents.map((intent) => (
              <TableRow key={intent.id}>
                <TableCell>{formatDateMty(intent.transfer_date)}</TableCell>
                <TableCell className="font-mono">{formatCurrency(Number(intent.amount))}</TableCell>
                <TableCell
                  className="font-mono max-w-[10rem] truncate"
                  title={intent.tracking_key ?? undefined}
                >
                  {intent.tracking_key ?? "—"}
                </TableCell>
                <TableCell>{intentStatusLabel(intent.status)}</TableCell>
                <TableCell className="max-w-sm whitespace-normal text-sm text-muted-foreground">
                  {intent.status === "rejected" ? intent.review_notes || "El equipo no agregó un motivo." : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export function ForeignCurrencyNotice({ moneda, balanceLabel }: { moneda: string; balanceLabel: string }) {
  return (
    <Card>
      <CardContent className="pt-6 space-y-1">
        <p className="text-sm font-medium">Esta factura es en {moneda}.</p>
        <p className="text-sm text-muted-foreground">
          El saldo es {balanceLabel}. Por ahora los pagos en {moneda} se
          coordinan con tu ejecutivo de cuenta; la transferencia SPEI en
          pesos no aplica para esta factura.
        </p>
      </CardContent>
    </Card>
  );
}

export function MxnPaymentSection({ balance, reportableBalance, concept, pendingReported, canReport, reportBlock, onReport }: {
  balance: number;
  reportableBalance: number;
  concept: string;
  pendingReported: number;
  canReport: boolean;
  /** Estado de negocio: el saldo reportable ya quedó cubierto por reportes en revisión. */
  reportBlock: BusinessBlock | null;
  onReport: () => void;
}) {
  return (
    <>
      {reportableBalance > 0 ? (
        <StpTransferCard amount={reportableBalance} concept={concept} />
      ) : (
        <Card><CardContent className="pt-6 text-sm">
          El saldo de {formatCurrency(balance)} ya está reportado y en revisión. Espera la confirmación antes de transferir de nuevo.
        </CardContent></Card>
      )}
      <div className="flex gap-2">
        {/* `canReport` cubre la condición técnica (datos del cliente aún no
            disponibles); el bloqueo de negocio se explica aparte. */}
        <BlockedActionButton onClick={onReport} disabled={!canReport} block={reportBlock}>
          Ya transferí — reportar pago
        </BlockedActionButton>
        {pendingReported > 0 && (
          <p className="text-xs text-muted-foreground self-center">
            Tienes {formatCurrency(pendingReported)} en revisión.
          </p>
        )}
      </div>
      {reportBlock && <BlockedActionNotice block={reportBlock} />}
    </>
  );
}

export function PaidCard() {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm">Esta factura no tiene saldo pendiente.</p>
      </CardContent>
    </Card>
  );
}

interface PaymentSectionArgs {
  balance: number;
  reportableBalance: number;
  concept: string;
  pendingReported: number;
  moneda: string;
  isMxn: boolean;
  balanceLabel: string;
  canReport: boolean;
  reportBlock: BusinessBlock | null;
  onReport: () => void;
}

function renderPaymentSection(args: PaymentSectionArgs) {
  if (args.balance <= 0) return <PaidCard />;
  if (args.isMxn) {
    return (
      <MxnPaymentSection
        balance={args.balance}
        reportableBalance={args.reportableBalance}
        concept={args.concept}
        pendingReported={args.pendingReported}
        canReport={args.canReport}
        reportBlock={args.reportBlock}
        onReport={args.onReport}
      />
    );
  }
  return <ForeignCurrencyNotice moneda={args.moneda} balanceLabel={args.balanceLabel} />;
}

export function PaymentQueryError({ onRetry, error }: { onRetry: () => void; error?: unknown }) {
  return (
    <PageContainer maxWidth="wide">
      <PageHeader title="Pagar factura" />
      <QueryErrorState entity="la información de pago" error={error} onRetry={onRetry} />
    </PageContainer>
  );
}

export function InvoiceNotFound() {
  return (
    <PageContainer maxWidth="wide">
      <PageHeader title="Pagar factura" backHref="/portal/invoices" backLabel="Facturas" />
      <p className="text-muted-foreground">Factura no encontrada</p>
    </PageContainer>
  );
}

export interface PaymentBodyProps {
  invoice: PortalInvoiceRow;
  invoicePayments: PortalPaymentRow[];
  intents: Intent[];
  customer: ReturnType<typeof usePortalCustomer>["data"];
  dlgOpen: boolean;
  setDlgOpen: (value: boolean) => void;
}

export function PaymentBody({
  invoice, invoicePayments, intents, customer, dlgOpen, setDlgOpen,
}: PaymentBodyProps) {
  const { balance, reportableBalance, pendingReported, moneda, isMxn, balanceLabel } =
    computeInvoiceTotals(invoice, invoicePayments, intents);

  const paymentSection = renderPaymentSection({
    balance,
    reportableBalance,
    concept: `${invoice.invoice_number}`,
    pendingReported,
    moneda,
    isMxn,
    balanceLabel,
    // Bloqueo de negocio real: ya no queda saldo por reportar (todo cubierto
    // por pagos aplicados o reportes en revisión).
    canReport: !!customer,
    reportBlock: reportableBalance > 0 ? null : describeBusinessBlock("portal_payment_fully_reported"),
    onReport: () => setDlgOpen(true),
  });

  return (
    <PageContainer maxWidth="wide">
      <PageHeader
        title={`Pagar ${invoice.invoice_number}`}
        backHref={`/portal/invoices/${invoice.id}`}
        backLabel="Factura"
      />
      <div className="-mt-2 flex items-center gap-2 text-sm text-muted-foreground">
        <StatusBadge status={invoice.status} />
        <span>Saldo: <span className="tabular-nums">{balanceLabel}</span></span>
      </div>

      {paymentSection}

      {intents.length > 0 && <PortalIntentsTable intents={intents} />}

      {customer && isMxn && (
        <ReportTransferDialog
          open={dlgOpen}
          onOpenChange={setDlgOpen}
          invoiceId={invoice.id}
          customerId={customer.id}
          balance={reportableBalance}
          pendingInReview={pendingReported}
        />
      )}
    </PageContainer>
  );
}
