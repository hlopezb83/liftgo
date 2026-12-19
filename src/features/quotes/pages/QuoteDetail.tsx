import { useParams } from "@tanstack/react-router";
import { NotesCard } from "@/components/domain/NotesCard";
import { ReadOnlyLineItemsTable } from "@/components/domain/ReadOnlyLineItemsTable";
import { TotalsSummary } from "@/components/domain/TotalsSummary";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { DocumentIcon } from "@/components/icons";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { AssignForkliftsCard } from "../components/AssignForkliftsCard";
import { QuoteConversionDialogs } from "../components/QuoteConversionDialogs";
import { QuoteCustomerCard } from "../components/QuoteCustomerCard";
import { QuoteDatesCard } from "../components/QuoteDatesCard";
import { QuoteDetailActions } from "../components/QuoteDetailActions";
import { QuoteHeaderBadges } from "../components/QuoteHeaderBadges";
import { useQuoteDetailLogic } from "../hooks/quoteDetail/useQuoteDetailLogic";
import { useQuoteSaleAssignmentStatus } from "../hooks/quoteDetail/useQuoteSaleAssignmentStatus";
import type { ComponentType } from "react";

interface QuoteDetailProps {
  LegacyReview?: ComponentType<{ quoteId: string; quoteNumber: string }>;
}

function QuoteDetailFallback({
  isLoading,
  isError,
  error,
  onRetry,
  onBack,
}: {
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
  onBack: () => void;
}) {
  if (isLoading) return <PageContainer><Skeleton className="h-64" /></PageContainer>;
  // GUI-FE-03 (G-ADM-02): un error de red NO es "cotización no encontrada".
  // Mismo patrón que PortalQuoteDetail: QueryErrorState + Reintentar.
  if (isError) {
    return (
      <PageContainer>
        <QueryErrorState entity="la cotización" error={error} onRetry={onRetry} />
      </PageContainer>
    );
  }
  return (
    <PageContainer>
      <EmptyState
        icon={DocumentIcon}
        title="Cotización no encontrada"
        subtitle="La cotización no está disponible en esta empresa."
        actionLabel="Volver a cotizaciones"
        onAction={onBack}
      />
    </PageContainer>
  );
}

export default function QuoteDetail({ LegacyReview }: QuoteDetailProps) {
  const { id } = useParams({ strict: false });
  const navigate = useNavigateTransition();
  const logic = useQuoteDetailLogic(id);

  const {
    quote, isLoading, lineItems, customerMatch, quoteType, isSale,
    alreadyConverted, linkedBookingId, alreadyInvoiced, draftInvoiceId, isConverting,
    setStatus, handleDelete, handleConvertClick,
    isError, error, refetchQuote,
  } = logic;

  const assignmentStatus = useQuoteSaleAssignmentStatus(isSale ? quote?.id : undefined, lineItems);

  if (isLoading || isError || !quote) {
    return (
      <QuoteDetailFallback
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => { void refetchQuote(); }}
        onBack={() => navigate("/quotes")}
      />
    );
  }

  const currency = quote.currency;
  const showAssignCard = isSale && quote.status === "accepted";
  const canInvoice = !isSale || assignmentStatus.isComplete;
  const invoiceBlockedReason = assignmentStatus.isComplete
    ? undefined
    : `Asigna los equipos del inventario antes de facturar (${assignmentStatus.totalAssigned}/${assignmentStatus.totalRequired} asignados)`;

  return (
    <PageContainer className="mx-auto max-w-7xl">
      <DetailPageHeader
        title={quote.quote_number}
        backTo="/quotes"
        badges={
          <QuoteHeaderBadges
            status={quote.status}
            quoteType={quoteType}
            isSale={isSale}
            currency={currency}
          />
        }
        actions={
          <QuoteDetailActions
            quote={quote}
            isSale={isSale}
            alreadyConverted={alreadyConverted}
            linkedBookingId={linkedBookingId}
            alreadyInvoiced={alreadyInvoiced}
            draftInvoiceId={draftInvoiceId}
            bookingLinksStatus={logic.bookingLinksStatus}
            invoiceLinksStatus={logic.invoiceLinksStatus}
            retryBookingLinks={logic.retryBookingLinks}
            retryInvoiceLinks={logic.retryInvoiceLinks}
            isConverting={isConverting}
            isUpdatingStatus={logic.isUpdatingStatus}
            isDeleting={logic.isDeleting}
            canInvoice={canInvoice}
            invoiceBlockedReason={invoiceBlockedReason}
            onSetStatus={setStatus}
            onConvertClick={handleConvertClick}
            onDelete={handleDelete}
          />
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <QuoteCustomerCard
          customerId={quote.customer_id}
          customerName={quote.customer_name}
          rfc={customerMatch?.rfc}
          cp={customerMatch?.domicilio_fiscal_cp}
        />
        <QuoteDatesCard
          isSale={isSale}
          startDate={quote.start_date}
          endDate={quote.end_date}
          validUntil={quote.valid_until}
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          <ReadOnlyLineItemsTable lineItems={lineItems} currency={currency} />
        </div>

        <aside aria-label="Resumen de la cotización" className="min-w-0 space-y-3 xl:sticky xl:top-16">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Resumen de la cotización</h2>
            {currency && <span className="text-xs text-muted-foreground">{currency}</span>}
          </div>
          <TotalsSummary
            subtotal={quote.subtotal}
            taxRate={quote.tax_rate}
            taxAmount={quote.tax_amount}
            total={quote.total}
            currency={currency}
          />
        </aside>
      </div>

      {LegacyReview && <LegacyReview quoteId={quote.id} quoteNumber={quote.quote_number} />}

      {quote.notes && <NotesCard value={quote.notes} title="Notas para el cliente" readOnly />}

      {showAssignCard && (
        <AssignForkliftsCard quoteId={quote.id} lineItems={lineItems} />
      )}

      <QuoteConversionDialogs logic={logic} />
    </PageContainer>
  );
}
