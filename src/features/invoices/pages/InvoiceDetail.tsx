import { useParams } from "@tanstack/react-router";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Skeleton } from "@/components/ui/skeleton";
import type { BookingWithForklift } from "@/features/bookings";
import { useCompanySettings } from "@/features/company-settings";
import { useQuote } from "@/features/quotes";
import { useUserRole } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import type { LineItem } from "@/lib/domain/invoiceHelpers";
import { parseLineItems } from "@/lib/domain/lineItems";
import { roundMoney, sumMoney } from "@/lib/money";
import { type PaymentLike, sumPaymentsInInvoiceCurrency } from "@/lib/money/paymentCurrency";
import { InvoiceDetailBody } from "../components/invoice-detail/InvoiceDetailBody";
import { useCreditNotesForInvoice } from "../hooks/creditNotes/useCreditNotes";
import { useInvoiceDetailActions } from "../hooks/invoiceDetail/useInvoiceDetailActions";
import { useInvoiceBookings } from "../hooks/useInvoiceBookings";
import { useInvoice } from "../hooks/useInvoices";
import { usePayments } from "../hooks/usePayments";
import { computeInvoiceCreditBalance } from "../lib/invoiceCreditBalance";
import { computeInvoiceVisibility } from "../lib/invoiceVisibility";

function computeCreditedAmount(creditNotes: Array<{ cfdi_status: string | null; status: string; cancellation_status: string | null; total: number }>): number {
  // E2: `sumMoney` en vez de `reduce` con floats crudos (mismo criterio que
  // `computeMaxCreditable` y la cartera).
  return sumMoney(
    creditNotes
      .filter((cn) => cn.cfdi_status === "stamped" && cn.status !== "cancelled" && cn.cancellation_status !== "accepted")
      .map((cn) => Number(cn.total)),
  );
}


function deriveInvoiceData(
  invoice: NonNullable<ReturnType<typeof useInvoice>["data"]>,
  payments: ReturnType<typeof usePayments>["data"],
  creditNotes: ReturnType<typeof useCreditNotesForInvoice>["data"],
  company: ReturnType<typeof useCompanySettings>["data"],
) {
  const paymentList = payments ?? [];
  const lineItems = parseLineItems<LineItem>(invoice.line_items);
  const cfdiStatus = invoice.cfdi_status ?? "pending";
  const { totalPaid, unconvertible: unconvertiblePayments } = sumPaymentsInInvoiceCurrency(
    paymentList as ReadonlyArray<PaymentLike>,
    invoice.moneda,
    invoice.tipo_cambio,
  );
  const creditedAmount = computeCreditedAmount(creditNotes ?? []);
  const total = Number(invoice.total);
  const visibility = computeInvoiceVisibility(
    invoice as Parameters<typeof computeInvoiceVisibility>[0],
    company as Parameters<typeof computeInvoiceVisibility>[1],
  );
  return {
    paymentList, lineItems, cfdiStatus, totalPaid, creditedAmount, total, unconvertiblePayments,
    creditBalance: computeInvoiceCreditBalance(invoice, paymentList, creditNotes ?? []),
    balance: roundMoney(total - totalPaid - creditedAmount),
    showCfdiError: Boolean(invoice.cfdi_error_message) && cfdiStatus !== "stamped",
    showCollectionNotes: !["paid", "draft"].includes(invoice.status),
    visibility,
    ppdStamped: visibility.showRepColumn,
  };
}

export default function InvoiceDetail() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigateTransition();
  const { data: invoice, isLoading, isError, error, refetch } = useInvoice(id);
  const paymentsQuery = usePayments(id);
  const creditNotesQuery = useCreditNotesForInvoice(id);
  const { data: userRole } = useUserRole();
  const { data: company } = useCompanySettings();
  const { data: sourceQuote } = useQuote(invoice?.quote_id ?? undefined);
  const { data: invoiceBookingsRows } = useInvoiceBookings(id);
  const sourceBookings: BookingWithForklift[] = (invoiceBookingsRows ?? [])
    .map((r) => (r as unknown as { bookings: BookingWithForklift | null }).bookings)
    .filter((b): b is BookingWithForklift => !!b);

  const actions = useInvoiceDetailActions(invoice ?? undefined, refetch);

  if (isLoading) {
    return <InvoiceDetailSkeleton />;
  }
  if (isError) {
    return (
      <PageContainer>
        <QueryErrorState entity="la factura" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }
  if (!invoice || !id) {
    return (
      <PageContainer>
        <EmptyState
          title="Factura no encontrada"
          actionLabel="Volver"
          onAction={() => navigate("/invoices")}
        />
      </PageContainer>
    );
  }

  // Un historial pendiente o fallido no equivale a cero pagos/notas de crédito.
  // Ocultar también las acciones evita registrar un cobro con saldo incompleto.
  if (paymentsQuery.isError || creditNotesQuery.isError) {
    return (
      <PageContainer>
        <QueryErrorState
          entity="los pagos y notas de crédito de la factura"
          error={[paymentsQuery.error, creditNotesQuery.error].find(Boolean)}
          isRetrying={paymentsQuery.isFetching || creditNotesQuery.isFetching}
          onRetry={() => { void paymentsQuery.refetch(); void creditNotesQuery.refetch(); }}
        />
      </PageContainer>
    );
  }
  if (paymentsQuery.isPending || creditNotesQuery.isPending) return <InvoiceDetailSkeleton />;

  const derived = deriveInvoiceData(invoice, paymentsQuery.data, creditNotesQuery.data, company);

  return (
    <PageContainer maxWidth="wide">
      <InvoiceDetailBody
        invoice={invoice}
        id={id}
        derived={derived}
        actions={actions}
        userRole={userRole ?? undefined}
        sourceQuote={sourceQuote}
        sourceBookings={sourceBookings}
        refetch={refetch}
      />
    </PageContainer>
  );
}

function InvoiceDetailSkeleton() {
  return (
    <PageContainer className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64" />
    </PageContainer>
  );
}

