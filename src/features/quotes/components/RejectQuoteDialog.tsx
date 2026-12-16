import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";
import { ErrorIcon } from "@/components/icons";

interface Props {
  quoteNumber: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
  isPending?: boolean;
}

// BL-R8-19 (R8-FE-15): mismo patrón que CloseLostDialog del CRM — rechazar
// sin motivo dejaba rejection_reason NULL pese a tener columna.
export function RejectQuoteDialog({ quoteNumber, open, onOpenChange, onConfirm, isPending }: Props) {
  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={onOpenChange}
      isPending={isPending}
      width="md"
      title="Rechazar cotización"
      description={
        <>La cotización <span className="font-medium">{quoteNumber}</span> pasará a estado Rechazada. El motivo quedará registrado.</>
      }
      label="Motivo del rechazo"
      required
      placeholder="Ej. El cliente encontró mejor precio / pospondrá el proyecto"
      minLength={1}
      minLengthMessage="Describe el motivo del rechazo"
      submitLabel="Confirmar rechazo"
      submitVariant="destructive"
      submitIcon={<ErrorIcon className="h-4 w-4 mr-1" />}
      onSubmit={onConfirm}
    />
  );
}
