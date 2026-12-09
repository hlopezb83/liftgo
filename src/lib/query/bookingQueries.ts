import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { e2eVisibilityFilter, LIST_FETCH_LIMIT } from "@/lib/supabase/constants";

type BookingListRow = Awaited<ReturnType<typeof fetchBookingList>>[number];
type BookingDetailRow = Awaited<ReturnType<typeof fetchBookingDetail>>;

export async function fetchBookingList(forkliftId?: string) {
  let query = supabase
    .from("bookings")
    .select("*, forklifts(name, model)")
    .or(e2eVisibilityFilter())
    .order("start_date", { ascending: false })
    .limit(LIST_FETCH_LIMIT);
  if (forkliftId) query = query.eq("forklift_id", forkliftId);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

async function fetchBookingDetail(id: string) {
  const { data, error } = await supabase
    .from("bookings")
    .select("*, forklifts(name, model)")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}

export const bookingQueries = defineEntityQueries<"bookings", BookingListRow[], BookingDetailRow>(
  "bookings",
  {
    list: (filter) => {
      const forkliftId = filter?.forkliftId as string | undefined;
      return () => fetchBookingList(forkliftId);
    },
    detail: (id) => () => fetchBookingDetail(id),
  },
);

/** Server-filtered, incremental list for the delivery booking selector. */
type ConfirmedDeliveryBooking = Pick<
  Tables<"bookings">,
  "id" | "booking_number" | "customer_name" | "start_date" | "end_date" | "forklift_id" | "status"
> & {
  forklifts: { name: string; model: string } | null;
};

export const DELIVERY_BOOKING_PAGE_SIZE = 100;

export async function fetchConfirmedDeliveryBookings(
  page: number,
  visibility: string,
): Promise<ConfirmedDeliveryBooking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select("id, booking_number, customer_name, start_date, end_date, forklift_id, status, forklifts(name, model)")
    .or(visibility)
    .eq("status", "confirmed")
    .order("start_date", { ascending: false })
    .order("id", { ascending: false })
    .range(page * DELIVERY_BOOKING_PAGE_SIZE, page * DELIVERY_BOOKING_PAGE_SIZE + DELIVERY_BOOKING_PAGE_SIZE)
    .returns<ConfirmedDeliveryBooking[]>();
  if (error) throw error;
  return data ?? [];
}
