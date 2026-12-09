import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { typedZodResolver } from "@/lib/forms/zodResolver";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Se invoca con el motivo validado (min 3 chars). El caller ejecuta la mutación. */
  onConfirm: (notes: string) => void;
  pending: boolean;
}

const schema = z.object({
  notes: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().min(3, "Describe el motivo (mínimo 3 caracteres)")),
});
type FormValues = z.input<typeof schema>;

export function SupplierPaymentRejectDialog({ open, onOpenChange, onConfirm, pending }: Props) {
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: { notes: "" },
    mode: "onChange",
  });

  useEffect(() => {
    if (open) form.reset({ notes: "" });
  }, [open, form]);

  const submit = form.handleSubmit((values) => onConfirm(values.notes.trim()));

  return (
    <FormDialog
      isPending={pending}
      open={open}
      onOpenChange={onOpenChange}
      title="Rechazar REP"
      description="Indica el motivo del rechazo del complemento de pago."
    >
      <Form {...form}>
        <form onSubmit={submit} className="space-y-4">
          <TextareaField
            control={form.control}
            name="notes"
            label="Motivo"
            required
            rows={3}
            placeholder="Ej. UUID no corresponde a la factura"
          />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={pending} />
            <Button
              type="submit"
              variant="destructive"
              disabled={!form.formState.isValid || pending}
            >
              Rechazar
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
