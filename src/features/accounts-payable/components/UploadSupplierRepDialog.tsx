import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { RequiredMark } from "@/components/forms/RequiredMark";
import { UploadIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { useUploadSupplierRep } from "../hooks/useSupplierRepMutations";
import { REP_MAX_FILE_BYTES } from "../lib/supplierRepConstants";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paymentId: string;
  billId: string;
  paymentAmountLabel: string;
}

const fileLimit = `${REP_MAX_FILE_BYTES / 1024 ** 2} MB`;
const fileSizeError = `El archivo supera el límite de ${fileLimit}.`;
const withinFileLimit = (file: File | null) => file === null || file.size <= REP_MAX_FILE_BYTES;

const schema = z.object({
  xml: z
    .custom<File | null>((v) => v instanceof File, { message: "El XML del REP es obligatorio" })
    .refine(withinFileLimit, fileSizeError),
  pdf: z
    .custom<File | null>((v) => v === null || v instanceof File, { message: "Archivo inválido" })
    .refine(withinFileLimit, fileSizeError)
    .default(null),
});
type FormValues = z.input<typeof schema>;

export function UploadSupplierRepDialog({
  open, onOpenChange, paymentId, billId, paymentAmountLabel,
}: Props) {
  const upload = useUploadSupplierRep();
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: { xml: null, pdf: null },
    mode: "onChange",
  });

  useEffect(() => {
    if (open) form.reset({ xml: null, pdf: null });
  }, [open, form]);

  const onSubmit = form.handleSubmit((values) => {
    if (!(values.xml instanceof File)) return;
    upload.mutate(
      { paymentId, xmlFile: values.xml, pdfFile: values.pdf ?? null, billId },
      { onSuccess: () => onOpenChange(false) },
    );
  });

  const handleOpenChange = (o: boolean) => {
    if (!upload.isPending) onOpenChange(o);
  };

  return (
    <FormDialog
      isPending={upload.isPending}
      open={open}
      onOpenChange={handleOpenChange}
      title="Cargar Complemento de Pago"
      description={`Carga el XML del REP que envió el proveedor por el pago de ${paymentAmountLabel}. Se valida tipo P, RFC del emisor, UUID de la factura y monto.`}
    >
      <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-4">
          <FormField
            control={form.control}
            name="xml"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  XML del REP<RequiredMark />
                </FormLabel>
                <FormControl>
                  <Input
                    type="file"
                    accept=".xml,application/xml,text/xml"
                    disabled={upload.isPending}
                    ref={field.ref}
                    onChange={(e) => field.onChange(e.target.files?.[0] ?? null)}
                  />
                </FormControl>
                <FormDescription>Máximo {fileLimit}.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="pdf"
            render={({ field }) => (
              <FormItem>
                <FormLabel>PDF del REP (opcional)</FormLabel>
                <FormControl>
                  <Input
                    type="file"
                    accept="application/pdf"
                    disabled={upload.isPending}
                    ref={field.ref}
                    onChange={(e) => field.onChange(e.target.files?.[0] ?? null)}
                  />
                </FormControl>
                <FormDescription>Máximo {fileLimit}.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={upload.isPending} />
            <Button type="submit" disabled={upload.isPending}>
              {upload.isPending ? (
                <><SpinnerIcon className="h-4 w-4 mr-1 animate-spin" /> Validando…</>
              ) : (
                <><UploadIcon className="h-4 w-4 mr-1" /> Cargar y validar</>
              )}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
