import { useEntityMutation } from "@/hooks/useEntityMutation";
import { maintenanceLogQueries, useMaintenanceLogs, type MaintenanceLog } from "@/hooks/useMaintenanceQueries";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import {
  stripOrganizationId,
  type WithoutOrganization,
} from "@/lib/organization/writeContext";
import { maintenanceInvalidationKeys } from "../lib/maintenanceInvalidationKeys";

export { maintenanceLogQueries, useMaintenanceLogs, type MaintenanceLog };

export function useCreateMaintenanceLog() {
  return useEntityMutation({
    // Tramo 4: la empresa la asigna el trigger de contexto, nunca el formulario.
    mutationFn: async (log: WithoutOrganization<TablesInsert<"maintenance_logs">>) => {
      const { data, error } = await supabase
        .from("maintenance_logs")
        .insert(stripOrganizationId(log) as TablesInsert<"maintenance_logs">)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: maintenanceInvalidationKeys,
    errorTitle: "Error al crear registro de mantenimiento",
  });
}

export function useUpdateMaintenanceLog() {
  return useEntityMutation({
    mutationFn: async (
      { id, ...updates }: { id: string } & Partial<WithoutOrganization<MaintenanceLog>>,
    ) => {
      const { data, error } = await supabase
        .from("maintenance_logs")
        .update(stripOrganizationId(updates))
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: maintenanceInvalidationKeys,
    errorTitle: "Error al actualizar registro de mantenimiento",
  });
}

export function useDeleteMaintenanceLog() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("soft_delete_maintenance_log", { p_log_id: id });
      if (error) throw error;
    },
    invalidateKeys: maintenanceInvalidationKeys,
    errorTitle: "Error al archivar registro de mantenimiento",
  });
}

/** R5-A6: restaura una OT archivada (solo admin; la RPC revalida el rol). */
export function useRestoreMaintenanceLog() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("restore_maintenance_log", { p_log_id: id });
      if (error) throw error;
      return id;
    },
    invalidateKeys: maintenanceInvalidationKeys,
    successMsg: "Orden de trabajo restaurada",
    errorTitle: "No se pudo restaurar la orden de trabajo",
  });
}
