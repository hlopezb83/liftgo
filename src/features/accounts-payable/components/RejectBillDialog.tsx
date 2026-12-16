import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";
import { useRejectSupplierBill } from "../hooks/useBillApprovalMutations";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
}

export function RejectBillDialog({ open, onOpenChange, billId, billNumber }: Props) {
  const reject = useRejectSupplierBill();

  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={onOpenChange}
      isPending={reject.isPending}
      title={`Rechazar factura ${billNumber}`}
      description="La factura quedará marcada como rechazada y no podrá pagarse. Indica el motivo para que quede registrado en la bitácora."
      label="Motivo del rechazo"
      required
      rows={4}
      placeholder="Describe el motivo del rechazo"
      minLength={3}
      minLengthMessage="Describe el motivo (mínimo 3 caracteres)"
      validateOnChange
      submitLabel="Rechazar"
      submitPendingLabel="Rechazando…"
      submitVariant="destructive"
      onSubmit={(notes) => {
        reject.mutate(
          { billId, notes },
          { onSuccess: () => onOpenChange(false) },
        );
      }}
    />
  );
}
