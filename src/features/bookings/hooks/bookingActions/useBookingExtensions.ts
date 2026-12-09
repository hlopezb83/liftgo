import { useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { fleetKeys, forkliftKeys } from "@/lib/query/entityKeys";
import { bookingKeys } from "../../lib/queryKeys";
import type { ExtensionLinkedInvoice, ExtensionRebillAuthorization } from "../../lib/extensionBilling";

const sel = (s: string): string => s;

const BOOKING_EXTENSION_COLUMNS = sel(
  "id, booking_id, original_end_date, new_end_date, reason, created_at, invoice_id, billed_at, pending_invoice_id",
);

/** Estado fiscal de la factura ligada: distingue «Facturada» de «Factura cancelada». */
const BOOKING_EXTENSION_LIST_COLUMNS = sel(
  `${BOOKING_EXTENSION_COLUMNS}, invoice:invoices!booking_extensions_invoice_id_fkey(status, cfdi_status, cancellation_status, cfdi_uuid)`,
);

export type BookingExtensionListRow = Tables<"booking_extensions"> & {
  invoice: ExtensionLinkedInvoice | null;
};

export function useBookingExtensions(bookingId?: string) {
  return useQuery({
    queryKey: bookingId ? bookingKeys.extensions(bookingId) : [...bookingKeys.all, "extensions"],
    enabled: !!bookingId,
    staleTime: 60_000,
    // An invoice may have reserved the extension while this page was unmounted.
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_extensions")
        .select(BOOKING_EXTENSION_LIST_COLUMNS)
        .eq("booking_id", bookingId ?? "")
        .order("created_at", { ascending: false })
        .returns<BookingExtensionListRow[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
}

type UntypedFrom = (table: string) => {
  select: (columns: string) => {
    in: (column: string, values: string[]) => {
      eq: (column: string, value: string) => PromiseLike<{
        data: ExtensionRebillAuthorization[] | null;
        error: { message: string } | null;
      }>;
    };
  };
};

/**
 * Autorizaciones pendientes de liberación para las extensiones de la reserva
 * (registradas al cancelar su factura). Es informativo: si no se puede leer,
 * la tarjeta muestra el estado normal y el bloqueo no cambia.
 */
export function useExtensionRebillAuthorizations(bookingId: string | undefined, extensionIds: string[]) {
  return useQuery({
    queryKey: [...(bookingId ? bookingKeys.extensions(bookingId) : bookingKeys.all), "rebill-authorizations", extensionIds],
    enabled: !!bookingId && extensionIds.length > 0,
    staleTime: 60_000,
    refetchOnMount: "always",
    retry: false,
    queryFn: async () => {
      // Tabla posterior a los tipos generados: mismo cliente y sesión.
      const from = supabase.from.bind(supabase) as unknown as UntypedFrom;
      const { data, error } = await from("extension_rebill_authorizations")
        .select("extension_id, status")
        .in("extension_id", extensionIds)
        .eq("status", "pending");
      if (error) return [];
      return data ?? [];
    },
  });
}

/**
 * Extensión individual + contexto de facturación (reserva, cliente y tarifas
 * del equipo). Lo consume el prefill de "Facturar extensión" (v7.307.0).
 */
export type BookingExtensionWithContext = Tables<"booking_extensions"> & {
  bookings: {
    id: string;
    booking_number: string | null;
    customer_id: string | null;
    customer_name: string | null;
    daily_rate: number | null;
    weekly_rate: number | null;
    monthly_rate: number | null;
    currency: string | null;
    tipo_cambio: number | null;
    recurring_billing: boolean | null;
    forklifts: {
      name: string | null;
      serial_number: string | null;
      daily_rate: number | null;
      weekly_rate: number | null;
      monthly_rate: number | null;
    } | null;
  } | null;
};

export function useBookingExtension(extensionId?: string) {
  return useQuery({
    queryKey: [...bookingKeys.all, "extension", extensionId ?? ""],
    enabled: !!extensionId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_extensions")
        .select(
          `${BOOKING_EXTENSION_COLUMNS}, bookings!inner(id, booking_number, customer_id, customer_name, daily_rate, weekly_rate, monthly_rate, currency, tipo_cambio, recurring_billing, forklifts(name, serial_number, daily_rate, weekly_rate, monthly_rate))`,
        )
        .eq("id", extensionId ?? "")
        .maybeSingle()
        .returns<BookingExtensionWithContext | null>();
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Extiende una reserva vía RPC atómica `extend_booking`.
 * Valida rol, buffer de mantenimiento de 3 días y colisión de ventanas
 * en una sola transacción. Ver Sprint 2 · Ola 2.1 (BL-A5 / BL-A6).
 */
export function useCreateBookingExtension() {
  return useEntityMutation({
    mutationFn: async (ext: {
      booking_id: string;
      original_end_date: string;
      new_end_date: string;
      reason?: string;
    }) => {
      const { data, error } = await supabase.rpc("extend_booking", {
        p_booking_id: ext.booking_id,
        p_new_end_date: ext.new_end_date,
        ...(ext.reason ? { p_reason: ext.reason } : {}),
      });
      if (error) throw error;
      return { id: data ?? undefined, booking_id: ext.booking_id };
    },
    // BL-A2: se invalidan bookings + booking_extensions + fleet — la RPC puede
    // cambiar el estado operativo derivado de la unidad al extender el rango.
    invalidateKeysFn: (_d, vars) => [
      bookingKeys.extensions(vars.booking_id),
      bookingKeys.all,
      fleetKeys.all,
      forkliftKeys.all,
    ],
    successMsg: "Reserva extendida",
    errorTitle: "Error al extender reserva",
  });
}

/**
 * Libera una extensión cuya factura quedó cancelada de forma definitiva para
 * poder refacturarla. La RPC revalida rol, empresa y estado fiscal, y deja el
 * motivo en la bitácora; la factura anterior no se modifica.
 */
export function useReleaseExtensionBilling() {
  return useEntityMutation({
    retry: false,
    mutationFn: async (vars: { extension_id: string; booking_id: string; reason: string }) => {
      const { error } = await supabase.rpc("release_cancelled_extension_invoice", {
        p_extension_id: vars.extension_id,
        p_reason: vars.reason,
      });
      if (error) throw error;
      return { booking_id: vars.booking_id };
    },
    invalidateKeysFn: (_d, vars) => [bookingKeys.extensions(vars.booking_id), bookingKeys.all],
    successMsg: "Extensión liberada para refacturar",
    errorTitle: "No se pudo liberar la extensión",
  });
}
