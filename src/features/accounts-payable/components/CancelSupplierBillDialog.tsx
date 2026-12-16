import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";
import { useCancelSupplierBill } from "../hooks/useSupplierBillMutations";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
  onCancelled?: () => void;
}

export function CancelSupplierBillDialog({
  open, onOpenChange, billId, billNumber, onCancelled,
}: Props) {
  const cancel = useCancelSupplierBill();

  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={onOpenChange}
      isPending={cancel.isPending}
      title={`Cancelar registro de factura ${billNumber}`}
      description="Cancela el registro de esta factura en el ERP. No cancela el CFDI ante el SAT. Solo se permite cuando no tiene pagos aplicados."
      label="Motivo (opcional)"
      cancelLabel="Volver"
      submitLabel="Cancelar registro"
      submitPendingLabel="Cancelando…"
      submitVariant="destructive"
      onSubmit={(reason) => {
        cancel.mutate(
          { id: billId, reason: reason || undefined },
          {
            onSuccess: () => {
              onOpenChange(false);
              onCancelled?.();
            },
          },
        );
      }}
    />
  );
}
