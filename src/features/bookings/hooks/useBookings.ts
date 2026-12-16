import { useQuery } from "@tanstack/react-query";
import {
  bookingQueries,
  useBooking,
  useBookings,
  useConfirmedBookingsForDelivery,
} from "@/hooks/useBookingQueries";
import { supabase } from "@/integrations/supabase/client";
import { toYMD } from "@/lib/date/toYMD";
import { e2eVisibilityFilter } from "@/lib/supabase/constants";
import { bookingKeys } from "../lib/queryKeys";
export type { Booking, BookingWithForklift } from "@/types/rental";
export {
  bookingQueries,
  useBooking,
  useBookings,
  useConfirmedBookingsForDelivery,
};

/**
 * Límite del listado por rango (drilldown de utilización / calendario).
 * El hook pide BOOKINGS_RANGE_LIMIT + 1 filas para distinguir "2000 exactas" de
 * "truncado" (mismo patrón que LIST_FETCH_LIMIT/LIST_PAGE_LIMIT): el consumidor
 * recorta a BOOKINGS_RANGE_LIMIT y muestra un aviso si length > límite.
 */
export const BOOKINGS_RANGE_LIMIT = 2000;

const BOOKING_RANGE_COLUMNS =
  "id, organization_id, booking_number, customer_id, customer_name, customer_contact, forklift_id, start_date, end_date, status, return_status, currency, tipo_cambio, daily_rate, weekly_rate, monthly_rate, last_billed_date, recurring_billing, quote_id, quote_rental_line_index, site_contact_name, site_contact_phone, is_e2e, e2e_scope, version, created_at, updated_at, forklifts(name, model)";

const DRILLDOWN_RANGE_COLUMNS =
  "id, booking_number, customer_name, forklift_id, start_date, end_date, status";

/**
 * Variante de useBookings con filtro server-side por rango de fechas.
 * Útil para Calendario / Dashboard donde solo importan reservas que se traslapan con un periodo.
 */
export function useBookingsRange(
  from: string | Date,
  to: string | Date,
) {
  const fromStr = typeof from === "string" ? from : toYMD(from);
  const toStr = typeof to === "string" ? to : toYMD(to);

  return useQuery({
    queryKey: [...bookingKeys.range(), fromStr, toStr] as const,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select(BOOKING_RANGE_COLUMNS)
        .or(e2eVisibilityFilter())
        .gte("end_date", fromStr)
        .lte("start_date", toStr)
        .order("start_date", { ascending: true })
        .limit(BOOKINGS_RANGE_LIMIT + 1); // +1: detectar truncamiento real
      if (error) throw error;
      return data;
    },
  });
}

export function useForkliftBookingsRange(
  forkliftId: string | null,
  from: string | Date,
  to: string | Date,
) {
  const fromStr = typeof from === "string" ? from : toYMD(from);
  const toStr = typeof to === "string" ? to : toYMD(to);

  return useQuery({
    queryKey: [...bookingKeys.range(), fromStr, toStr, forkliftId] as const,
    staleTime: 60_000,
    enabled: Boolean(forkliftId),
    queryFn: async () => {
      if (!forkliftId) return [];
      const { data, error } = await supabase
        .from("bookings")
        .select(DRILLDOWN_RANGE_COLUMNS)
        .or(e2eVisibilityFilter())
        .eq("forklift_id", forkliftId)
        .gte("end_date", fromStr)
        .lte("start_date", toStr)
        .order("start_date", { ascending: true })
        .limit(BOOKINGS_RANGE_LIMIT + 1); // +1: detectar truncamiento real
      if (error) throw error;
      return data;
    },
  });
}

export {
  useCreateBooking,
  useUpdateBooking,
  useDeleteBooking,
  useCancelBooking,
} from "./useBookingMutations";
