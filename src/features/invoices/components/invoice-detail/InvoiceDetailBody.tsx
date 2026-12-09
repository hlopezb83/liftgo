import { useLocation } from "@tanstack/react-router";
import { ReadOnlyLineItemsTable } from "@/components/domain/ReadOnlyLineItemsTable";
import { TotalsSummary } from "@/components/domain/TotalsSummary";
import { WarnIcon } from "@/components/icons";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { BookingWithForklift } from "@/features/bookings";
import type { useQuote } from "@/features/quotes";
import type { LineItem } from "@/lib/domain/invoiceHelpers";
import { getInvoiceBackNavigation } from "@/lib/navigation/customerInvoiceOrigins";
import { StampErrorDialog } from "../StampErrorDialog";
import { InvoiceCreditBalanceCard } from "./InvoiceCreditBalanceCard";
import { InvoiceCreditNotesCard } from "./InvoiceCreditNotesCard";
import { InvoiceDetailActions } from "./InvoiceDetailActions";
import { InvoiceDetailBadges } from "./InvoiceDetailBadges";
import { InvoiceDetailDialogs } from "./InvoiceDetailDialogs";
import { InvoiceDetailIdentifiers } from "./InvoiceDetailIdentifiers";
import { InvoiceFinancialOverview } from "./InvoiceFinancialOverview";
import { InvoiceFiscalDataCard } from "./InvoiceFiscalDataCard";
import { InvoiceHistoryCard } from "./InvoiceHistoryCard";
import { InvoicePaymentSummary } from "./InvoicePaymentSummary";
import { InvoiceSourceLinks } from "./InvoiceSourceLinks";
import { InvoiceSummaryCards } from "./InvoiceSummaryCards";
import { PaymentIntentsSection } from "./PaymentIntentsSection";
import { ValidateReceptorButton } from "./ValidateReceptorButton";
import type { useInvoiceDetailActions } from "../../hooks/invoiceDetail/useInvoiceDetailActions";
import type { useInvoice } from "../../hooks/useInvoices";
import type { usePayments } from "../../hooks/usePayments";
import type { InvoiceCreditBalance } from "../../lib/invoiceCreditBalance";
import type { computeInvoiceVisibility } from "../../lib/invoiceVisibility";

type Invoice = NonNullable<ReturnType<typeof useInvoice>["data"]>;
type Payment = NonNullable<ReturnType<typeof usePayments>["data"]>[number];
type Quote = ReturnType<typeof useQuote>["data"];
type ActionsBundle = ReturnType<typeof useInvoiceDetailActions>;
type Visibility = ReturnType<typeof computeInvoiceVisibility>;

interface Derived {
  paymentList: Payment[];
  lineItems: LineItem[];
  cfdiStatus: string;
  creditBalance?: InvoiceCreditBalance;
  totalPaid: number;
  creditedAmount: number;
  total: number;
  balance: number;
  /** FIX B6: pagos en otra moneda que no se pudieron convertir. */
  unconvertiblePayments: number;
  showCfdiError: boolean;
  showCollectionNotes: boolean;
  visibility: Visibility;
  ppdStamped: boolean;
}

interface Props {
  invoice: Invoice;
  id: string;
  derived: Derived;
  actions: ActionsBundle;
  userRole?: string;
  sourceQuote: Quote;
  sourceBookings: BookingWithForklift[];
  refetch: () => void;
}

function stampDialogData(error: Props["actions"]["stampError"]) {
  return { message: error?.message ?? "", kind: error?.kind ?? "unknown", customerId: error?.customerId ?? null,
    receptor: error?.receptor, error: error?.error };
}

export function InvoiceDetailBody({
  invoice, id, derived, actions, userRole, sourceQuote, sourceBookings, refetch,
}: Props) {
  const locationState = useLocation({ select: (loc) => loc.state });
  const backNavigation = getInvoiceBackNavigation(locationState, invoice.customer_id);
  const { paymentList, lineItems, cfdiStatus, totalPaid, creditedAmount, total, balance,
    unconvertiblePayments, showCfdiError, showCollectionNotes, visibility, ppdStamped } = derived;
  const currency = invoice.moneda ?? "MXN";
  const invoiceFiscalExtras: Invoice & {
    cancellation_status?: string | null;
    cfdi_xml_pending?: boolean | null;
  } = invoice;

  return (
    <>
      <DetailPageHeader
        title={invoice.invoice_number}
        {...backNavigation}
        badges={
          <InvoiceDetailBadges
            invoiceStatus={invoice.status}
            cfdiStatus={cfdiStatus}
            cancellationStatus={invoiceFiscalExtras.cancellation_status ?? null}
            showSandboxChip={visibility.showSandboxChip}
            cfdiXmlPending={Boolean(invoiceFiscalExtras.cfdi_xml_pending)}
          />
        }
        actions={
          <InvoiceDetailActions
            invoice={invoice}
            cfdiStatus={cfdiStatus}
            userRole={userRole}
            visibility={visibility}
            balance={balance}
            isStamping={actions.stampCfdi.isPending}
            onOpenPayment={() => actions.setPaymentDialogOpen(true)}
            onEdit={actions.handleEdit}
            onRecoveredXml={refetch}
            onStamp={actions.handleStamp}
            onDownloadXml={actions.handleDownloadXml}
            onCancelCfdi={() => actions.setCancelDialogOpen(true)}
            onDelete={() => actions.setDeleteDialogOpen(true)}
          />
        }
      />

      {unconvertiblePayments > 0 && (
        <Alert variant="destructive">
          <WarnIcon className="h-4 w-4" />
          <AlertDescription>
            {unconvertiblePayments === 1
              ? "1 pago está registrado"
              : `${unconvertiblePayments} pagos están registrados`} en otra moneda sin tipo de cambio,
            por lo que no se incluyen en el saldo. Captura el tipo de cambio para que el saldo cuadre.
          </AlertDescription>
        </Alert>
      )}

      <InvoiceFinancialOverview
        total={total}
        totalPaid={totalPaid}
        balance={balance}
        creditedAmount={creditedAmount}
        currency={currency}
      />

      <InvoiceSummaryCards
        customerId={invoice.customer_id}
        customerName={invoice.customer_name}
        rfc={invoice.receptor_rfc}
        issuedAt={invoice.issued_at}
        dueDate={invoice.due_date ?? ""}
        paidAt={invoice.paid_at}
        cfdiUuid={invoice.cfdi_uuid}
        cfdiErrorMessage={invoice.cfdi_error_message}
        showCfdiError={showCfdiError}
      />

      <InvoiceDetailIdentifiers
        cfdiUuid={invoice.cfdi_uuid}
        serie={invoice.serie}
        folio={invoice.folio}
        isStamped={Boolean(invoice.cfdi_uuid) || invoice.cfdi_status === "stamped"}
      />

      <InvoiceSourceLinks sourceQuote={sourceQuote} sourceBookings={sourceBookings} />
      <InvoiceFiscalDataCard invoice={invoice} extraActions={<ValidateReceptorButton invoice={invoice} />} />
      <ReadOnlyLineItemsTable lineItems={lineItems} currency={currency} />
      <TotalsSummary
        subtotal={Number(invoice.subtotal)}
        taxRate={Number(invoice.tax_rate)}
        taxAmount={Number(invoice.tax_amount)}
        total={total}
        currency={currency}
      />

      <InvoicePaymentSummary
        totalPaid={totalPaid}
        balance={balance}
        payments={paymentList}
        ppdStamped={ppdStamped}
        allowRepMutations={visibility.allowRepMutations}
        creditedAmount={creditedAmount}
        currency={currency}
        exchangeRate={invoice.tipo_cambio}
      />
      <PaymentIntentsSection invoiceId={id} />
      {derived.creditBalance && <InvoiceCreditBalanceCard balance={derived.creditBalance} />}
      <InvoiceCreditNotesCard invoice={invoice} />
      <InvoiceHistoryCard invoiceId={id} />

      <InvoiceDetailDialogs
        invoiceId={id}
        invoiceNumber={invoice.invoice_number}
        invoiceTotal={total}
        invoiceCurrency={invoice.moneda}
        invoiceExchangeRate={invoice.tipo_cambio == null ? null : Number(invoice.tipo_cambio)}
        invoiceIssuedAt={invoice.issued_at ?? null}
        balance={balance}
        notes={invoice.notes}
        showCollectionNotes={showCollectionNotes}
        paymentOpen={actions.paymentDialogOpen}
        setPaymentOpen={actions.setPaymentDialogOpen}
        cancelOpen={actions.cancelDialogOpen}
        setCancelOpen={actions.setCancelDialogOpen}
        deleteOpen={actions.deleteDialogOpen}
        setDeleteOpen={actions.setDeleteDialogOpen}
        onCancelSuccess={refetch}
        onDelete={actions.handleDelete}
        ppdStamped={ppdStamped}
      />

      <StampErrorDialog
        open={!!actions.stampError}
        onOpenChange={(o) => { if (!o) actions.clearStampError(); }}
        {...stampDialogData(actions.stampError)}
      />
    </>
  );
}
