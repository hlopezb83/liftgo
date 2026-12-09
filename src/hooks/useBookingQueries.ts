import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  bookingQueries,
  DELIVERY_BOOKING_PAGE_SIZE,
  fetchBookingList,
  fetchConfirmedDeliveryBookings,
} from "@/lib/query/bookingQueries";
import { bookingKeys } from "@/lib/query/entityKeys";
import { e2eVisibilityFilter } from "@/lib/supabase/constants";

export { bookingQueries };

export function useBookings(forkliftId?: string) {
  // Mantiene el key legacy `bookingKeys.byForklift(id)` para no romper invalidaciones
  // dispersas y prefetches en calendarios; el listado plano usa el key canónico.
  const listOptions = bookingQueries.list();
  return useQuery(
    forkliftId
      ? {
          queryKey: bookingKeys.byForklift(forkliftId),
          staleTime: 60_000,
          queryFn: () => fetchBookingList(forkliftId),
        }
      : listOptions,
  );
}

export function useBooking(bookingId?: string) {
  return useQuery({
    ...bookingQueries.detail(bookingId ?? ""),
    enabled: !!bookingId,
  });
}

export function useConfirmedBookingsForDelivery(enabled: boolean) {
  const visibility = e2eVisibilityFilter();
  return useInfiniteQuery({
    queryKey: bookingKeys.deliveryConfirmed(visibility),
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchConfirmedDeliveryBookings(pageParam, visibility),
    getNextPageParam: (page, _pages, pageIndex) =>
      page.length > DELIVERY_BOOKING_PAGE_SIZE ? pageIndex + 1 : undefined,
  });
}
