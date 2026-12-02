import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import { callRpc } from "@/lib/rpc";
import { LIST_FETCH_LIMIT } from "@/lib/supabase/constants";
import type { ReconciledDelivery } from "../lib/historicalReconciliation";

const DELIVERY_SELECT = "*, forklifts(name, model), historical_reconciliation:delivery_historical_reconciliations(*)";
// List and booking/sibling reads keep their operational fields without downloading signatures.
const DELIVERY_LIST_SELECT = "id, organization_id, delivery_number, type, status, forklift_id, booking_id, scheduled_date, scheduled_time, completed_at, completed_no_evidence_reason, address, driver_name, driver_phone, hours_reading, transport_cost, charged_to_customer, notes, created_at, updated_at, forklifts(name, model), historical_reconciliation:delivery_historical_reconciliations(*)";

type DeliveryRow = Awaited<ReturnType<typeof fetchDeliveryDetail>>;
type DeliveryList = Awaited<ReturnType<typeof fetchDeliveryList>>;

export type CompleteDeliveryInput = {
  id: string;
  signature_base64?: string;
  hours_reading?: number;
  completed_no_evidence_reason?: string;
};

async function fetchDeliveryDetail(id: string) {
  const { data, error } = await supabase
    .from("deliveries")
    .select(DELIVERY_SELECT)
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as unknown as ReconciledDelivery;
}

async function fetchDeliveryList(bookingId?: string) {
  let query = supabase.from("deliveries").select(DELIVERY_LIST_SELECT).order("scheduled_date").limit(LIST_FETCH_LIMIT);
  if (bookingId) query = query.eq("booking_id", bookingId);
  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as Omit<ReconciledDelivery, "signature_base64">[];
}

export const deliveryQueries = defineEntityQueries<"deliveries", DeliveryList, DeliveryRow>(
  "deliveries",
  {
    list: (filter) => async () => {
      const bookingId = filter?.bookingId as string | null | undefined;
      return fetchDeliveryList(bookingId ?? undefined);
    },
    detail: (id: string) => async () => fetchDeliveryDetail(id),
  },
);

export const deliveryKeys = deliveryQueries.keys;

export function useDelivery(id?: string) {
  return useQuery({
    ...deliveryQueries.detail(id ?? ""),
    enabled: !!id,
  });
}

export function useDeliveries(bookingId?: string) {
  return useQuery(deliveryQueries.list({ bookingId: bookingId ?? null }));
}

export function useCreateDelivery() {
  return useEntityMutation({
    // Multi-organización: organization_id lo resuelve la base, el cliente no lo envía.
    mutationFn: async (delivery: Omit<TablesInsert<"deliveries">, "delivery_number" | "organization_id">) => {
      const { data, error } = await supabase.from("deliveries").insert(delivery as TablesInsert<"deliveries">).select().single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: [deliveryKeys.all, ["bookings"] as const, operationSummaryKeys.dashboardStats.all],
    invalidateKeysFn: (_data, vars) =>
      vars.status === "completed"
        ? [
            ["forklifts"] as const,
            ["status_logs"] as const,
            operationSummaryKeys.fleetLocations.all,
            operationSummaryKeys.forkliftLocation.all,
            operationSummaryKeys.forkliftFinancials.all,
          ]
        : [],
    errorTitle: "Error al crear entrega",
  });
}

export function useUpdateDelivery() {
  return useEntityMutation({
    mutationFn: async ({ id, ...updates }: TablesUpdate<"deliveries"> & { id: string }) => {
      const { data, error } = await supabase.from("deliveries").update(updates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: [deliveryKeys.all, ["bookings"] as const, operationSummaryKeys.dashboardStats.all],
    errorTitle: "Error al actualizar entrega",
  });
}

/**
 * Completa la entrega mediante la frontera transaccional de dominio. La RPC
 * bloquea reserva, entrega y unidad antes de validar la transición, evitando
 * que una vista obsoleta reviva una entrega cancelada o rente una unidad que
 * entró a mantenimiento en otra sesión.
 */
export function useCompleteDelivery() {
  return useEntityMutation({
    mutationFn: async ({
      id,
      signature_base64,
      hours_reading,
      completed_no_evidence_reason,
    }: CompleteDeliveryInput) => {
      return callRpc<Tables<"deliveries">>("complete_delivery", {
        p_delivery_id: id,
        p_signature_base64: signature_base64,
        p_hours_reading: hours_reading,
        p_completed_no_evidence_reason: completed_no_evidence_reason,
      });
    },
    invalidateKeys: [deliveryKeys.all, ["bookings"] as const, ["forklifts"] as const, ["status_logs"] as const, operationSummaryKeys.dashboardStats.all, operationSummaryKeys.fleetLocations.all, operationSummaryKeys.forkliftLocation.all, operationSummaryKeys.forkliftFinancials.all],
    errorTitle: "Error al completar entrega",
  });
}

const correctionKeys = [
  deliveryKeys.all, ["bookings"] as const, ["forklifts"] as const, ["status_logs"] as const,
  ["return_inspections"] as const, operationSummaryKeys.dashboardStats.all,
  operationSummaryKeys.fleetLocations.all, operationSummaryKeys.forkliftLocation.all,
  operationSummaryKeys.forkliftFinancials.all,
];

/** Solo admin: corrige la fecha real de una entrega completada (auditado). */
export function useCorrectDeliveryDate() {
  return useEntityMutation({
    mutationFn: async ({ id, date, reason }: { id: string; date: string; reason: string }) => {
      // La captura corrige un día, no una hora. Su inicio en Monterrey conserva
      // ese día sin enviar una hora futura cuando se corrige hoy por la mañana.
      const completedAt = new Date(`${date}T00:00:00-06:00`).toISOString();
      return callRpc<string>("correct_delivery_completed_at", {
        p_delivery_id: id, p_completed_at: completedAt, p_reason: reason,
      });
    },
    invalidateKeys: correctionKeys,
    successMsg: "Fecha de entrega corregida",
    errorTitle: "Error al corregir la fecha",
  });
}

/** Solo admin: anula una entrega completada capturada por error (auditado). */
export function useVoidDelivery() {
  return useEntityMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      callRpc<string>("void_completed_delivery", { p_delivery_id: id, p_reason: reason }),
    invalidateKeys: correctionKeys,
    successMsg: "Entrega anulada",
    errorTitle: "Error al anular la entrega",
  });
}

export function useDeleteDelivery() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("deliveries").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    invalidateKeys: [deliveryKeys.all, ["bookings"] as const, operationSummaryKeys.dashboardStats.all],
    errorTitle: "Error al eliminar entrega",
  });
}
