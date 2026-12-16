import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";
import { serviceTypeLabel } from "@/lib/constants";
import { useReopenWorkOrder } from "../hooks/useReopenWorkOrder";
import type { MaintenanceLog } from "../hooks/useMaintenanceLogs";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log: (MaintenanceLog & { forklift_name?: string }) | null;
  onReopened?: () => void;
}

/**
 * Reapertura de una OT cerrada por error (solo admin). El motivo es
 * obligatorio porque la RPC lo exige y queda en la bitácora `status_logs`.
 */
export function ReopenWorkOrderDialog({ open, onOpenChange, log, onReopened }: Props) {
  const reopen = useReopenWorkOrder();

  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={onOpenChange}
      isPending={reopen.isPending}
      title="Reabrir orden de trabajo"
      description={log ? `${serviceTypeLabel(log.service_type)} — ${log.forklift_name ?? "Equipo"}` : undefined}
      testId="reopen-work-order-dialog"
      label="¿Por qué se reabre esta OT?"
      required
      placeholder="Ej.: se cerró por error, falta cargar refacciones del servicio"
      minLength={5}
      minLengthMessage="Describe el motivo de la reapertura (mínimo 5 caracteres)"
      afterField={
        <p className="text-xs text-muted-foreground">
          Al reabrirla vuelve a estado “En progreso” y podrás capturar refacciones y mano de obra.
          El movimiento queda registrado en la bitácora.
        </p>
      }
      submitLabel="Reabrir OT"
      submitPendingLabel="Guardando…"
      onSubmit={(reason) => {
        if (!log) return;
        reopen.mutate(
          { id: log.id, reason },
          {
            onSuccess: () => {
              onOpenChange(false);
              onReopened?.();
            },
          },
        );
      }}
    />
  );
}
