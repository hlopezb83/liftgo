import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CheckboxField, SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { CANCELLATION_REASONS } from "@/lib/domain/satCatalogs";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { useCancelCfdi } from "../../hooks/cfdi/useCancelCfdi";
import { useInvoiceHasLinkedExtension } from "../../hooks/cfdi/useInvoiceLinkedExtensions";
import { cancelCfdiSchema, defaultRebillAuthorization, type CancelCfdiFormValues } from "../../lib/cancelCfdiSchema";
import type { z } from "zod";

type FormValues = z.input<typeof cancelCfdiSchema>;

const INITIAL_MOTIVE = "02";

function motiveLabel(code: string): string {
  return CANCELLATION_REASONS.find((r) => r.code === code)?.label ?? code;
}

function initialValues(): CancelCfdiFormValues {
  return {
    motive: INITIAL_MOTIVE,
    substitutionUuid: "",
    authorizeRebill: false,
    rebillReason: `Refacturación tras cancelar: ${motiveLabel(INITIAL_MOTIVE)}`,
  };
}

interface CancelCfdiDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTotal: number;
  onSuccess: () => void;
}

export function CancelCfdiDialog({
  open, onOpenChange, invoiceId, invoiceNumber, invoiceTotal, onSuccess,
}: CancelCfdiDialogProps) {
  const cancelCfdi = useCancelCfdi();
  const form = useForm<FormValues, unknown, CancelCfdiFormValues>({
    resolver: typedZodResolver(cancelCfdiSchema),
    defaultValues: initialValues(),
  });
  const linkedExtension = useInvoiceHasLinkedExtension(invoiceId, open);
  const hasExtension = linkedExtension.data === true;

  useEffect(() => {
    if (open) form.reset(initialValues());
  }, [open, form]);

  const motive = useWatch({ control: form.control, name: "motive" });
  const authorizeRebill = useWatch({ control: form.control, name: "authorizeRebill" });
  const needsSubstitution = motive === "01";
  const rebillTouched = !!form.formState.dirtyFields.authorizeRebill;
  const reasonTouched = !!form.formState.dirtyFields.rebillReason;

  // La casilla y el motivo siguen al motivo SAT mientras el usuario no los cambie.
  useEffect(() => {
    if (!hasExtension) return;
    if (!rebillTouched) {
      form.setValue("authorizeRebill", defaultRebillAuthorization(motive));
    }
    if (!reasonTouched) {
      form.setValue("rebillReason", `Refacturación tras cancelar: ${motiveLabel(motive)}`);
    }
  }, [form, hasExtension, motive, rebillTouched, reasonTouched]);

  const onSubmit = (values: CancelCfdiFormValues) => {
    cancelCfdi.mutate(
      {
        invoiceId,
        motive: values.motive,
        substitutionUuid: needsSubstitution ? values.substitutionUuid.trim() : null,
        rebill: hasExtension
          ? { authorize: values.authorizeRebill, reason: values.rebillReason }
          : null,
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSuccess();
        },
      },
    );
  };

  return (
    <FormDialog
      isPending={cancelCfdi.isPending}
      open={open}
      onOpenChange={onOpenChange}
      title={`Cancelar CFDI de la factura ${invoiceNumber}`}
      description="Selecciona el motivo de cancelación según el SAT."
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {invoiceTotal > 1000 && (
            <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              ⚠️ Facturas mayores a $1,000 MXN requieren aprobación del receptor ante el SAT.
            </div>
          )}
          <SelectField
            control={form.control}
            name="motive"
            label="Motivo"
            required
            options={CANCELLATION_REASONS.map((r) => ({ value: r.code, label: r.label }))}
          />
          {needsSubstitution && (
            <TextField
              control={form.control}
              name="substitutionUuid"
              label="UUID de factura sustituta"
              required
              placeholder="00000000-0000-0000-0000-000000000000"
              description="Captura el UUID (folio fiscal) del CFDI que sustituye a este."
            />
          )}
          {hasExtension && (
            <div className="space-y-3 rounded-lg border p-3">
              <CheckboxField
                control={form.control}
                name="authorizeRebill"
                label="Al confirmarse la cancelación ante el SAT, liberar la extensión para volver a facturarla"
                description="Solo desbloquea los días de la extensión; no emite ninguna factura. Si no la marcas, podrás liberarla después desde la reserva."
              />
              {authorizeRebill && (
                <TextareaField
                  control={form.control}
                  name="rebillReason"
                  label="Motivo de la refacturación"
                  required
                  rows={2}
                  description="Queda registrado en la bitácora con tu usuario."
                />
              )}
            </div>
          )}
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={cancelCfdi.isPending} label="Cerrar" />
            <Button type="submit" variant="destructive" disabled={cancelCfdi.isPending || linkedExtension.isLoading}>
              {cancelCfdi.isPending ? "Cancelando…" : "Confirmar Cancelación"}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
