import { useState } from "react";
import { SuccessIcon, DeleteIcon, EditIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RoleGuard } from "@/layouts/RoleGuard";
import { deliveryTypeLabel } from "../lib/deliveryDetailHelpers";

interface DeliveryActionsProps {
  status: string;
  type: string;
  number: string;
  canDelete: boolean;
  isDeleting?: boolean;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
}

export function DeliveryActions({ status, type, number, canDelete, isDeleting, onEdit, onComplete, onDelete }: DeliveryActionsProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-2">
      {/* FIX-R2-08 (02-FIX-10 frontend): cancelled tampoco se puede completar;
          el backend ya lo rechaza — ocultar en vez de mostrar el error crudo. */}
      <RoleGuard module="Entregas" minAccess="full" fallback={null}>
        {status === "scheduled" && (
          <Button variant="outline" size="sm" onClick={onEdit}>
            <EditIcon className="h-4 w-4 mr-1" /> Reprogramar
          </Button>
        )}
        {status !== "completed" && status !== "cancelled" && (
          <Button size="sm" onClick={onComplete}>
            <SuccessIcon className="h-4 w-4 mr-1" /> Completar
          </Button>
        )}
      </RoleGuard>
      {/* DB3-15: completed nunca se borra; scheduled solo admin — ocultar en
          vez de dejar que el clic truene con el error SQL del guard. */}
      {canDelete && (
        <RoleGuard module="Entregas" minAccess="full" fallback={null}>
          <Button variant="outline" size="sm" className="text-destructive" disabled={isDeleting} onClick={() => setOpen(true)}>
            <DeleteIcon className="h-4 w-4 mr-1" /> Eliminar
          </Button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title={`¿Eliminar la ${deliveryTypeLabel(type).toLocaleLowerCase("es-MX")} ${number}?`}
            description="Esta acción no se puede deshacer."
            confirmLabel="Eliminar"
            destructive
            loading={isDeleting}
            onConfirm={onDelete}
          />
        </RoleGuard>
      )}
    </div>
  );
}
