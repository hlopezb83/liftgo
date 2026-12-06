import { useQuery } from "@tanstack/react-query";
import { deliveryQueries } from "@/features/deliveries";

/**
 * Queries deliveries/transports associated with a booking when the user has read access.
 */
export function useBookingDeliveries(bookingId: string | undefined, enabled: boolean) {
  return useQuery({
    ...deliveryQueries.list({ bookingId }),
    enabled,
  });
}
