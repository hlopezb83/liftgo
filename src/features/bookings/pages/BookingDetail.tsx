import { Link, useLocation, useParams } from "@tanstack/react-router";
import { useMemo } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasModuleAccess } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { isValidUuid } from "@/lib/isValidUuid";
import { BookingBillingCard } from "../components/booking-detail/BookingBillingCard";
import { BookingCustomerCard } from "../components/booking-detail/BookingCustomerCard";
import { BookingExtensionsCard } from "../components/booking-detail/BookingExtensionsCard";
import { BookingHourometerCard } from "../components/booking-detail/BookingHourometerCard";
import { BookingNextStepCard } from "../components/booking-detail/BookingNextStepCard";
import { BookingSummaryCard } from "../components/booking-detail/BookingSummaryCard";
import { BookingTransportsCard } from "../components/booking-detail/BookingTransportsCard";
import { BookingActions } from "../components/BookingActions";
import { BookingStatusHistory } from "../components/BookingStatusHistory";
import { useBookingExtensions, useExtensionRebillAuthorizations } from "../hooks/bookingActions/useBookingExtensions";
import { useBookingDeliveries } from "../hooks/bookingDetail/useBookingDeliveries";
import { useBookingHourometer } from "../hooks/bookingDetail/useBookingHourometer";
import { useBooking } from "../hooks/useBookings";
import { pendingRebillExtensionIds } from "../lib/extensionBilling";

function bookingBackTo(state: unknown): string {
  const quoteOrigin = (state as { quoteReturnTo?: unknown } | null)?.quoteReturnTo;
  if (typeof quoteOrigin === "string" && quoteOrigin.startsWith("/quotes/") && isValidUuid(quoteOrigin.slice(8))) return quoteOrigin;
  const origin = (state as { calendarReturnTo?: unknown } | null)?.calendarReturnTo;
  return typeof origin === "string" && /^\/calendar(?:\?[^#]*)?$/.test(origin) ? origin : "/bookings";
}

export default function BookingDetail() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigateTransition();
  const locationState = useLocation({ select: (location) => location.state });
  const backTo = bookingBackTo(locationState);
  const { data: booking, isLoading, isError, error, refetch } = useBooking(id);
  const canReadTransports = useHasModuleAccess("Entregas", "read");
  const { data: deliveries, isLoading: transportsLoading, isError: transportsError, error: transportsErrorValue, isFetching: transportsFetching, fetchStatus: transportsFetchStatus, refetch: refetchTransports } = useBookingDeliveries(id, canReadTransports);
  const extensionsQuery = useBookingExtensions(id);
  const extensionIds = useMemo(() => (extensionsQuery.data ?? []).map((e) => e.id), [extensionsQuery.data]);
  const rebillAuthorizations = useExtensionRebillAuthorizations(id, extensionIds);
  const releaseAuthorizedIds = useMemo(
    () => pendingRebillExtensionIds(rebillAuthorizations.data),
    [rebillAuthorizations.data],
  );

  const readableDeliveries = canReadTransports ? deliveries : undefined;
  const hourometer = useBookingHourometer(
    !transportsLoading && !transportsError ? readableDeliveries : undefined,
  );

  const canViewForklift = useHasModuleAccess("Flota", "read");
  const canViewCustomer = useHasModuleAccess("Clientes", "read");

  if (isLoading) {
    return (
      <PageContainer maxWidth="wide">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer maxWidth="wide">
        <QueryErrorState entity="la reserva" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }

  if (!booking) {
    return (
      <PageContainer maxWidth="wide">
        <EmptyState
          title="Reserva no encontrada"
          actionLabel="Volver"
          onAction={() => navigate(backTo)}
        />
      </PageContainer>
    );
  }

  const forkliftName = booking.forklifts?.name ?? "";
  const forkliftModel = booking.forklifts?.model ?? "";
  const extensionsList = extensionsQuery.data ?? [];

  return (
    <PageContainer maxWidth="wide">
      <DetailPageHeader
        title={booking.booking_number}
        backTo={backTo}
        actions={<BookingActions
          booking={booking}
          deliveries={readableDeliveries}
          transportsLoading={transportsLoading}
          transportsError={transportsError}
        />}
      />
      <BookingSummaryCard
        forkliftId={booking.forklift_id}
        canViewForklift={canViewForklift}
        name={forkliftName}
        model={forkliftModel}
        startDate={booking.start_date}
        endDate={booking.end_date}
        status={booking.status}
      />
      <BookingNextStepCard
        booking={booking} deliveries={readableDeliveries}
        isLoading={transportsLoading || transportsFetching || transportsFetchStatus === "paused"}
        isError={transportsError}
      />
      <BookingQuoteLink quoteId={booking.quote_id} />
      <BookingTransportsCard
        deliveries={readableDeliveries}
        isLoading={transportsLoading}
        isError={transportsError}
        error={transportsErrorValue}
        isRetrying={transportsFetching}
        onRetry={() => { void refetchTransports(); }}
      />
      <BookingHourometerCard {...hourometer} />
      <div className="grid gap-4 sm:gap-6 sm:grid-cols-2">
        <BookingCustomerCard
          customerId={booking.customer_id}
          canViewCustomer={canViewCustomer}
          customerName={booking.customer_name}
          customerContact={booking.customer_contact}
          siteContactName={booking.site_contact_name}
          siteContactPhone={booking.site_contact_phone}
        />
        <BookingBillingCard booking={booking} />
      </div>
      <BookingExtensionsCard
        extensions={extensionsList}
        releaseAuthorizedIds={releaseAuthorizedIds}
        billingChecking={!extensionsQuery.isFetchedAfterMount || extensionsQuery.fetchStatus !== "idle"}
        billingError={extensionsQuery.isError}
        billingErrorValue={extensionsQuery.error}
        onRetryBilling={() => { void extensionsQuery.refetch(); }}
        recurringBilling={booking.recurring_billing}
      />

      <BookingStatusHistory bookingId={booking.id} />
    </PageContainer>
  );
}

function BookingQuoteLink({ quoteId }: { quoteId: string | null }) {
  const canRead = useHasModuleAccess("Cotizaciones", "read");
  if (!canRead || !quoteId) return null;
  return <Button asChild variant="outline" className="justify-self-start">
    <Link to="/quotes/$id" params={{ id: quoteId }}>Ver cotización de origen</Link>
  </Button>;
}
