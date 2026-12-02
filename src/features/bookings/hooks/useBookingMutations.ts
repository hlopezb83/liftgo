import { deliveryKeys } from "@/features/deliveries";
import { fleetKeys, forkliftKeys } from "@/features/fleet";
import { quoteKeys } from "@/features/quotes";
import { reportKeys } from "@/features/reports";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { businessBlockSummary } from "@/lib/rules/businessBlocks";
import { assertRowsAffected } from "@/lib/supabase/assertRowsAffected";
import { notifyWarning } from "@/lib/ui/appFeedback";
import { bookingKeys } from "../lib/queryKeys";

// Lectores de reservas afectados por altas, cambios de fecha/equipo y bajas.
// No invalidar el root: los historiales y otras reservas no cambiaron.
const bookingCollectionKeys = [
  bookingKeys.lists(), bookingKeys.range(), bookingKeys.byForkliftAll(),
  bookingKeys.deliveryConfirmedAll(),
] as const;

export function useCreateBooking() {
  return useEntityMutation({
    // Multi-organización: organization_id lo resuelve la base, el cliente no lo envía.
    mutationFn: async (booking: Omit<TablesInsert<"bookings">, "booking_number" | "organization_id">) => {
      const { data, error } = await supabase.rpc("create_booking", {
        p_forklift_id: booking.forklift_id,
        p_customer_id: booking.customer_id ?? undefined,
        p_customer_name: booking.customer_name ?? undefined,
        p_customer_contact: booking.customer_contact ?? undefined,
        p_start_date: booking.start_date,
        p_end_date: booking.end_date,
        p_recurring_billing: booking.recurring_billing ?? false,
        p_quote_id: booking.quote_id ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    invalidateKeys: [...bookingCollectionKeys, fleetKeys.all, forkliftKeys.all, ["status_logs"] as const, reportKeys.all],
    invalidateKeysFn: (_d, vars) => (vars.quote_id ? [quoteKeys.all] : []),

    errorTitle: "Error al crear reserva",
  });
}

/**
 * A5-05: bloqueo optimista opt-in (mismo patrón que M-11a en clientes y R4-25
 * en facturas). El llamador envía `expectedVersion` — el `version` que tenía la
 * reserva al abrir el formulario. Si otro usuario guardó en el intermedio, el
 * trigger `bump_version_optimistic` ya incrementó la columna, el UPDATE afecta
 * 0 filas y abortamos en vez de pisar los cambios ajenos. Sin `expectedVersion`
 * se conserva el comportamiento anterior (cambios de estado internos).
 */
export function useUpdateBooking() {
  return useEntityMutation({
    mutationFn: async ({ id, expectedVersion, ...updates }: TablesUpdate<"bookings"> & {
      id: string;
      expectedVersion?: number | null;
    }) => {
      let q = supabase.from("bookings").update(updates).eq("id", id);
      if (expectedVersion != null) q = q.eq("version", expectedVersion);
      const { data, error } = await q.select();
      if (error) throw error;
      if ((!data || data.length === 0) && expectedVersion != null) {
        // Conflicto real solo si la versión cambió; si coincide, el UPDATE
        // falló por RLS/permisos y no hay que reportar un falso stale_write.
        const { data: still } = await supabase
          .from("bookings").select("version").eq("id", id).maybeSingle();
        if (still && still.version !== expectedVersion) {
          throw new Error("stale_write: otro usuario modificó esta reserva; recarga y vuelve a intentar");
        }
      }
      assertRowsAffected(data, "Actualizar reserva");
      return data[0];
    },

    // R17-E: refrescar también el detalle para que la vista de reserva vea
    // cambios (status, fechas, contactos) sin necesidad de F5.
    // M-17: `byForkliftAll()` cubre la key ["bookings","forklift",id] que
    // usa useBookings(forkliftId) — lists()/range() no la alcanzan.
    invalidateKeys: [...bookingCollectionKeys, fleetKeys.all, forkliftKeys.all, reportKeys.all],
    invalidateKeysFn: (_d, vars) => [bookingKeys.detail(vars.id)],
    errorTitle: "Error al actualizar reserva",
  });
}

export function useDeleteBooking() {
  return useEntityMutation({
    mutationFn: async (bookingId: string) => {
      const { error } = await supabase.rpc("delete_booking", { p_booking_id: bookingId });
      if (error) throw error;
      return bookingId;
    },
    invalidateKeys: [...bookingCollectionKeys, fleetKeys.all, forkliftKeys.all, ["status_logs"] as const, reportKeys.all],
    invalidateKeysFn: (_d, vars) => (vars.quote_id ? [quoteKeys.all] : []),
    invalidateKeysFn: (id) => [bookingKeys.detail(id)],
    errorTitle: "Error al eliminar reserva",
    // Reglas del backend (documentos ligados, estado no final) se explican
    // como bloqueo de negocio, no como error técnico.
    onBusinessBlock: (block) => {
      notifyWarning({ title: block.action, description: businessBlockSummary(block) });
    },
  });
}

export function useCancelBooking() {
  return useEntityMutation({
    mutationFn: async (input: string | { bookingId: string; reason?: string | null }) => {
      const bookingId = typeof input === "string" ? input : input.bookingId;
      const reason = typeof input === "string" ? undefined : (input.reason?.trim() || undefined);
      const { error } = await supabase.rpc("cancel_booking", {
        p_booking_id: bookingId,
        p_reason: reason,
      });
      if (error) throw error;
      return bookingId;
    },
    invalidateKeys: [deliveryKeys.all, quoteKeys.all, ...bookingCollectionKeys, fleetKeys.all, forkliftKeys.all, ["status_logs"] as const, reportKeys.all],
    invalidateKeysFn: (id) => [bookingKeys.detail(id)],
    errorTitle: "Error al cancelar reserva",
  });
}
