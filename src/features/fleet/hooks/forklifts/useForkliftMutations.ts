import { useMutation, useQueryClient } from "@tanstack/react-query";
import { reportKeys } from "@/features/reports";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import {
  stripOrganizationId,
  type WithoutOrganization,
} from "@/lib/organization/writeContext";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
import { notifyError } from "@/lib/ui/appFeedback";
import type { Forklift } from "@/types/rental";
import { mapForkliftMutationError } from "../../lib/forkliftPayload";
// FIX-R3-05: alta/estado de unidades alimenta utilización y utilidad por unidad.
import { forkliftKeys, insuranceAlertsKeys, statusLogKeys } from "../../lib/queryKeys";

export function useCreateForklift() {
  return useEntityMutation({
    // Tramo 4: la empresa la asigna el trigger de contexto, nunca el formulario.
    mutationFn: async (forklift: WithoutOrganization<TablesInsert<"forklifts">>) => {
      const { data, error } = await supabase
        .from("forklifts")
        .insert(stripOrganizationId(forklift) as TablesInsert<"forklifts">)
        .select()
        .single();
      if (error) throw error;
      const { error: logError } = await supabase.from("status_logs").insert({
        forklift_id: data.id,
        to_status: forklift.status || "available",
        note: "Registro inicial",
      });
      // FIX-12: no revertir la creación (ya fue exitosa), pero no silenciar el
      // fallo del historial inicial (RLS, red).
      if (logError) {
        notifyError({
          error: logError,
          title: "Montacargas creado, pero no se registró el historial inicial de estado",
        });
      }
      return data;
    },
    invalidateKeys: [forkliftKeys.all, insuranceAlertsKeys.all, reportKeys.all],
    errorTitle: "Error al crear montacargas",
    errorMessage: (error) => mapForkliftMutationError(error.message),
  });
}

export function useUpdateForklift() {
  const queryClient = useQueryClient();
  // R-arq 9b: migrado a `useEntityMutation` para heredar toast/translateDbError
  // consistentes. El `setQueryData` optimista se conserva vía `onSuccess` custom.
  return useEntityMutation({
    // M-11b: bloqueo optimista contra el `updated_at` que tenía el registro
    // cuando se cargó el formulario, más filtro `deleted_at IS NULL` para no
    // "revivir" una unidad archivada por otro usuario en paralelo.
    mutationFn: async ({ id, expectedUpdatedAt, ...updates }: WithoutOrganization<TablesUpdate<"forklifts">> & {
      id: string;
      expectedUpdatedAt?: string | null;
    }) => {
      let q = supabase
        .from("forklifts")
        .update(stripOrganizationId(updates))
        .eq("id", id)
        .is("deleted_at", null);
      if (expectedUpdatedAt) q = q.eq("updated_at", expectedUpdatedAt);
      const { data, error } = await q.select().maybeSingle();
      if (error) throw error;
      if (!data) {
        if (expectedUpdatedAt) {
          // FIX R6-12: incluir `updated_at` en el probe y compararlo con el
          // snapshot; si coincide, el UPDATE falló por RLS/permisos (no por
          // concurrencia) y no hay que reportar un falso stale_write.
          const { data: still } = await supabase
            .from("forklifts").select("updated_at").eq("id", id).is("deleted_at", null).maybeSingle();
          if (still && still.updated_at !== expectedUpdatedAt) {
            throw new Error("stale_write: otro usuario modificó este montacargas; recarga y vuelve a intentar");
          }
        }
        throw new Error("Actualizar montacargas: el registro no existe o fue archivado");
      }
      return data;
    },
    invalidateKeys: [
      forkliftKeys.all,
      insuranceAlertsKeys.all,
      operationSummaryKeys.forkliftFinancials.all,
      reportKeys.all,
    ],
    errorTitle: "Error al actualizar montacargas",
    errorMessage: (error) => mapForkliftMutationError(error.message),
    onSuccess: (data) => {
      queryClient.setQueryData<Forklift[]>(forkliftKeys.lists(), (old) =>
        old ? old.map((f) => (f.id === data.id ? { ...f, ...data } : f)) : old
      );
      queryClient.setQueryData(forkliftKeys.detail(data.id), data);
    },
  });
}

export function useDeleteForklift() {
  // R-arq 9b: mantenemos el patrón optimista (requiere `onMutate` que
  // `useEntityMutation` no expone), pero añadimos `notifyError` para no
  // silenciar fallos del RPC (renta activa, integridad referencial).
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("delete_forklift", { p_forklift_id: id });
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: forkliftKeys.all });
      const previous = queryClient.getQueryData<Forklift[]>(forkliftKeys.lists());
      queryClient.setQueryData<Forklift[]>(forkliftKeys.lists(), (old) => old?.filter((f) => f.id !== id));
      return { previous };
    },
    onError: (err: Error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(forkliftKeys.lists(), context.previous);
      notifyError({ title: "Error al eliminar montacargas", error: err });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: forkliftKeys.all });
      void queryClient.invalidateQueries({ queryKey: insuranceAlertsKeys.all });
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}


export function useUpdateStatus(opts?: { onBusinessBlock?: (block: BusinessBlock) => void }) {
  // R8 Bloque 3: la transición se delega al RPC `change_forklift_status`, que valida
  // renta activa, exige razón para maintenance/sold/retired e inserta el status_log
  // de forma atómica. `fromStatus` se mantiene en la firma por compatibilidad con los
  // consumidores existentes pero el RPC lo re-lee con FOR UPDATE.
  return useEntityMutation({
    mutationFn: async ({
      forkliftId, toStatus, note,
    }: { forkliftId: string; fromStatus?: string; toStatus: string; note?: string }) => {
      const { error } = await supabase.rpc("change_forklift_status", {
        p_forklift_id: forkliftId,
        p_new_status: toStatus,
        p_reason: note ?? undefined,
      });
      if (error) throw error;
    },
    invalidateKeys: [forkliftKeys.all, insuranceAlertsKeys.all, statusLogKeys.all, reportKeys.all],
    errorTitle: "Error al actualizar estado de montacargas",
    // Sprint 4 (Fix 4.4): mostrar el mensaje del servidor (p.ej. renta activa).
    errorMessage: (error) => error.message,
    // Si el RPC rechaza por una regla catalogada (renta activa), la vista
    // muestra el bloque explicativo y se suprime el toast genérico.
    onBusinessBlock: opts?.onBusinessBlock ? (block) => opts.onBusinessBlock?.(block) : undefined,
  });
}
