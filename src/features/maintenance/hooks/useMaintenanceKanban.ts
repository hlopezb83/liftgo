import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { businessBlockSummary, describeBusinessBlock } from "@/lib/rules/businessBlocks";
import { notifyValidation } from "@/lib/ui/appFeedback";
import { canModifyMaintenance } from "../lib/maintenanceAccess";
import { maintenanceLogKeys } from "../lib/queryKeys";
import {
  maintenanceLogQueries,
  useUpdateMaintenanceLog,
  type MaintenanceLog,
} from "./useMaintenanceLogs";
import type { DragEndEvent } from "@dnd-kit/core";

function dragTargetStatus(over: NonNullable<DragEndEvent["over"]>): string {
  return over.data.current?.type === "column"
    ? String(over.id)
    : (over.data.current?.status as string | undefined) ?? String(over.id);
}

/**
 * Encapsula el optimistic update del kanban de mantenimiento al arrastrar
 * tarjetas entre columnas. La vista solo conoce el handler y queda libre de
 * acoplamiento con TanStack Query.
 *
 * v7.268.0 (UX): soltar en "Completado" ya no cierra la OT en silencio;
 * se expone `pendingCloseId` para que la vista pida confirmación con el
 * resumen de costos antes de aplicar el cambio.
 */
export function useMaintenanceKanban(archived = false, canWrite = false) {
  const updateLog = useUpdateMaintenanceLog();
  const queryClient = useQueryClient();
  const [pendingCloseId, setPendingCloseId] = useState<string | null>(null);
  // R9-21: el kanban puede mostrarse tanto en la vista activa como en la de
  // archivados (`MaintenancePage` alterna `showArchived`); la key patcheada
  // debe coincidir EXACTAMENTE con la que usa `useMaintenanceLogs` para la
  // vista actualmente visible, o el drag & drop en archivados no refresca su
  // propia caché y además contamina la lista activa con datos ajenos.
  const kanbanListKey = maintenanceLogQueries.list({ forkliftId: null, archived })
    .queryKey as readonly unknown[];

  const onDragEnd = async (event: DragEndEvent) => {
    if (!canWrite || updateLog.isPending) return;
    const { active, over } = event;
    if (!over) return;

    const logId = String(active.id);
    const log = queryClient.getQueryData<MaintenanceLog[]>(kanbanListKey)?.find((l) => l.id === logId);
    if (!log || log.deleted_at) return;
    const sourceStatus = log.work_status || "pending";

    const newStatus = dragTargetStatus(over);

    if (!newStatus || !sourceStatus || sourceStatus === newStatus) return;

    // A6R2-5: una OT cerrada no se reabre arrastrando la tarjeta; el guard
    // `trg_guard_maintenance_reopen` ya lo rechaza en la base de datos y aquí
    // se explica en vez de dejar pasar el error crudo.
    if (!canModifyMaintenance(log, canWrite)) {
      const block = describeBusinessBlock("maintenance_work_order_closed");
      notifyValidation({ title: block.action, message: businessBlockSummary(block) });
      return;
    }

    if (newStatus === "completed") {
      setPendingCloseId(logId);
      return;
    }


    await queryClient.cancelQueries({ queryKey: kanbanListKey });
    const previous = queryClient.getQueryData<MaintenanceLog[]>(kanbanListKey);

    queryClient.setQueryData<MaintenanceLog[]>(
      kanbanListKey,
      (old) => old?.map((l) => (l.id === logId ? { ...l, work_status: newStatus } : l)),
    );

    updateLog.mutate(
      { id: logId, work_status: newStatus },
      {
        // BL-006: patch cache con la fila devuelta por el server para no depender
        // del refetch de background si un trigger sobreescribió work_status.
        onSuccess: (serverRow) => {
          if (!serverRow) return;
          const nextStatus = (serverRow as { work_status?: string }).work_status;
          if (!nextStatus || nextStatus === newStatus) return;
          queryClient.setQueryData<MaintenanceLog[]>(
            kanbanListKey,
            (old) => old?.map((l) => (l.id === logId ? { ...l, work_status: nextStatus } : l)),
          );
        },
        onError: () => {
          if (previous !== undefined) {
            queryClient.setQueryData(kanbanListKey, previous);
          }
          void queryClient.invalidateQueries({ queryKey: maintenanceLogKeys.all });
        },
      },
    );
  };

  return {
    onDragEnd,
    pendingCloseId,
    clearPendingClose: () => setPendingCloseId(null),
  };
}
