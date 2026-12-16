import { useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import {
  stripOrganizationId,
  type WithoutOrganization,
} from "@/lib/organization/writeContext";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { callRpc } from "@/lib/rpc";
import { LIST_FETCH_LIMIT } from "@/lib/supabase/constants";
import { damageInvalidationKeys } from "../lib/damageInvalidationKeys";
// FIX-R3-05: costos de reparación alimentan los reportes.

type DamageListRow = Awaited<ReturnType<typeof fetchDamageList>>[number];

async function fetchDamageList(archived = false) {
  // Ronda D·#1: sin `.limit()` PostgREST truncaba en 1000 filas en silencio y
  // los reportes de costos de daños subestimaban el total. Pedimos limit+1 para
  // poder detectar truncamiento aguas arriba.
  let q = supabase
    .from("damage_records")
    .select(
      "id, organization_id, booking_id, customer_id, forklift_id, inspection_id, invoice_id, maintenance_log_id, description, estimated_cost, actual_cost, actual_cost_recorded_at, actual_cost_source, previous_forklift_status, status, reported_by, repaired_at, deleted_at, deleted_by, created_at, updated_at, forklifts(name, model), customers(name)",
    )
    .order("created_at", { ascending: false })
    .limit(LIST_FETCH_LIMIT);
  // R5-A6: vista de archivados para poder restaurarlos.
  q = archived ? q.not("deleted_at", "is", null) : q.is("deleted_at", null);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

const damageRecordQueries = defineEntityQueries<"damage_records", DamageListRow[], never>(
  "damage_records",
  {
    list: (filter) => () => fetchDamageList(filter?.archived === true),
  },
);

export function useDamageRecords(archived = false) {
  return useQuery(damageRecordQueries.list({ archived }));
}

export function useCreateDamageRecord() {
  return useEntityMutation({
    // Tramo 4: la empresa la asigna el trigger de contexto, nunca el formulario.
    mutationFn: async (record: WithoutOrganization<TablesInsert<"damage_records">>) => {
      const { data, error } = await supabase
        .from("damage_records")
        .insert(stripOrganizationId(record) as TablesInsert<"damage_records">)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: damageInvalidationKeys,
    errorTitle: "Error al crear registro de daño",
  });
}

export function useUpdateDamageRecord() {
  return useEntityMutation({
    mutationFn: async (
      { id, ...updates }: WithoutOrganization<TablesUpdate<"damage_records">> & { id: string },
    ) => {
      const { data, error } = await supabase
        .from("damage_records")
        .update(stripOrganizationId(updates))
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: damageInvalidationKeys,
    errorTitle: "Error al actualizar registro de daño",
  });
}

/** Soft delete vía RPC (DB3-14a): restaura el estado coherente del montacargas
 *  y registra el archivo en status_logs. La RPC exige invoice_id o repaired. */
export function useArchiveDamageRecord() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      await callRpc<void>("soft_delete_damage_record", { p_damage_id: id });
      return id;
    },
    invalidateKeys: damageInvalidationKeys,
    errorTitle: "Error al archivar registro de daño",
  });
}

/** R5-A6: restaura un daño archivado (solo admin; la RPC revalida el rol). */
export function useRestoreDamageRecord() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      await callRpc<void>("restore_damage_record", { p_damage_id: id });
      return id;
    },
    invalidateKeys: damageInvalidationKeys,
    successMsg: "Registro de daño restaurado",
    errorTitle: "No se pudo restaurar el registro de daño",
  });
}

export function useSaveManualDamageReport() {
  return useEntityMutation({
    mutationFn: async (input: {
      forkliftId: string; customerId?: string; description: string; estimatedCost: number;
      damageId?: string; expectedUpdatedAt?: string;
    }) => callRpc<TablesInsert<"damage_records"> & { id: string; updated_at: string }>("save_manual_damage_report", {
      p_forklift_id: input.forkliftId, p_customer_id: input.customerId || undefined,
      p_description: input.description, p_estimated_cost: input.estimatedCost,
      p_damage_id: input.damageId, p_expected_updated_at: input.expectedUpdatedAt,
    }),
    invalidateKeys: damageInvalidationKeys,
    errorTitle: "No se pudo guardar el reporte de daño",
  });
}
