import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BlockedActionNotice } from "@/components/feedback/BlockedActionNotice";
import { TextareaField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
import { useApproveSupplierBill } from "../hooks/useBillApprovalMutations";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
}

const schema = z.object({
  notes: z.string().default(""),
});
type FormValues = z.input<typeof schema>;

export function ApproveBillDialog({ open, onOpenChange, billId, billNumber }: Props) {
  // Segregación de funciones: el backend rechaza aprobar tu propia factura.
  const [block, setBlock] = useState<BusinessBlock | null>(null);
  const approve = useApproveSupplierBill({ onBusinessBlock: setBlock });
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: { notes: "" },
  });

  useEffect(() => {
    if (open) form.reset({ notes: "" });
  }, [open, form]);

  const onSubmit = (values: z.output<typeof schema>) => {
    setBlock(null);
    approve.mutate(
      { billId, notes: values.notes.trim() || undefined },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <FormDialog
      isPending={approve.isPending}
      open={open}
      onOpenChange={onOpenChange}
      title={`Aprobar factura ${billNumber}`}
      description="Al aprobar, la factura quedará habilitada para registrar pagos."
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {block && <BlockedActionNotice block={block} />}
          <TextareaField
            control={form.control}
            name="notes"
            label="Notas (opcional)"
            rows={3}
          />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={approve.isPending} />
            <Button type="submit" disabled={approve.isPending}>
              {approve.isPending ? "Aprobando…" : "Aprobar"}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
