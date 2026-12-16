// Barrel público de la feature "bookings".
// Re-exporta la API consumida por otras features.
// Generado automáticamente; ampliar manualmente si hace falta.
import { createElement, lazy, Suspense, type ComponentProps } from "react";
import type { PostBookingDeliveryDialog as PostBookingDeliveryDialogComponent } from "./components/PostBookingDeliveryDialog";

const LazyPostBookingDeliveryDialog = lazy(() =>
  import("./components/PostBookingDeliveryDialog").then((m) => ({
    default: m.PostBookingDeliveryDialog,
  })),
);

export function PostBookingDeliveryDialog(
  props: ComponentProps<typeof PostBookingDeliveryDialogComponent>,
) {
  return createElement(
    Suspense,
    { fallback: null },
    createElement(LazyPostBookingDeliveryDialog, props),
  );
}
export { RecurringBillingBadge } from "./components/RecurringBillingBadge";
export { getValidTransitions } from "./hooks/bookingActions/useBookingActionsLogic";
export { useBookingExtension } from "./hooks/bookingActions/useBookingExtensions";
export { useCreateBooking } from "./hooks/useBookingMutations";
export {
  type Booking,
  BOOKINGS_RANGE_LIMIT,
  type BookingWithForklift,
  useBooking,
  useBookings,
  useBookingsRange,
  useForkliftBookingsRange,
} from "./hooks/useBookings";
export { rentalDaysInclusive } from "./lib/rentalDays";
export { allowsRecurringBilling } from "./lib/recurringBillingEligibility";
// v7.307.0: facturación de extensiones (consumido por la feature invoices).
export { buildExtensionLineItems, extensionBillableRange } from "./lib/extensionBilling";
