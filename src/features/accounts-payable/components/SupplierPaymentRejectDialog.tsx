import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Se invoca con el motivo validado (min 3 chars). El caller ejecuta la mutación. */
  onConfirm: (notes: string) => void;
  pending: boolean;
}

export function SupplierPaymentRejectDialog({ open, onOpenChange, onConfirm, pending }: Props) {
  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={onOpenChange}
      isPending={pending}
      title="Rechazar REP"
      description="Indica el motivo del rechazo del complemento de pago."
      label="Motivo"
      required
      placeholder="Ej. UUID no corresponde a la factura"
      minLength={3}
      minLengthMessage="Describe el motivo (mínimo 3 caracteres)"
      validateOnChange
      submitLabel="Rechazar"
      submitVariant="destructive"
      onSubmit={onConfirm}
    />
  );
}
