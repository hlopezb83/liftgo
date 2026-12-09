import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { TextField, CurrencyField, DateField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toYMD } from "@/lib/date/toYMD";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { nowMty } from "@/lib/utils";
import { useCreatePaymentIntent } from "../hooks/usePortalExtras";
import { makeSchema, transferDateError, TRANSFER_DATE_MAX_AGE_DAYS, TRANSFER_PROOF_MAX_MB, type ReportTransferFormValues } from "./reportTransferSchema";
import type { z } from "zod";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoiceId: string;
  customerId: string;
  /** Saldo reportable = saldo de la factura menos intents en revisión. */
  balance: number;
  /** Monto total ya reportado en intents pending_review (para el mensaje). */
  pendingInReview?: number;
}

type FormValues = ReportTransferFormValues;
type FormOutput = z.output<ReturnType<typeof makeSchema>>;

function transferDefaults(balance: number): FormValues {
  return { transferDate: nowMty(), amount: Number(balance.toFixed(2)), senderBank: "", senderLast4: "", trackingKey: "", proofFile: null };
}

function transferDraftKey(values: FormValues) {
  return JSON.stringify([values.transferDate?.getTime(), Number(values.amount), values.senderBank ?? "", values.senderLast4 ?? "", values.trackingKey ?? ""]);
}

function useTransferDraftSession(form: ReturnType<typeof useForm<FormValues, unknown, FormOutput>>, open: boolean, invoiceId: string, customerId: string, balance: number) {
  const previous = useRef({ open: false, invoiceId, customerId, balance, defaults: transferDefaults(balance) });
  const dirty = form.formState.isDirty;
  const baseAmount = Number(form.formState.defaultValues?.amount);
  useEffect(() => {
    const before = previous.current;
    previous.current = { ...before, open, invoiceId, customerId, balance };
    if (!open) return;
    const newSession = !before.open || before.invoiceId !== invoiceId || before.customerId !== customerId;
    // Read the current values at the refresh boundary: RHF's async resolver
    // can update isDirty after the remote response has already rendered.
    const current = form.getValues();
    const hasDraft = Boolean(current.proofFile) || transferDraftKey(current) !== transferDraftKey(before.defaults);
    if (newSession || (!hasDraft && baseAmount !== Number(balance.toFixed(2)))) {
      const defaults = transferDefaults(balance);
      previous.current.defaults = defaults;
      form.reset(defaults);
    }
    else if (before.balance !== balance) void form.trigger("amount");
  }, [form, open, invoiceId, customerId, balance, dirty, baseAmount]);
}

export function ReportTransferDialog({ open, onOpenChange, invoiceId, customerId, balance, pendingInReview = 0 }: Props) {
  const { mutate, isPending } = useCreatePaymentIntent();

  const form = useForm<FormValues, unknown, FormOutput>({
    resolver: typedZodResolver(makeSchema(balance, pendingInReview)),
    defaultValues: transferDefaults(balance),
    mode: "onChange",
  });

  useTransferDraftSession(form, open, invoiceId, customerId, balance);
  const balanceChanged = form.formState.isDirty && Number(form.formState.defaultValues?.amount) !== Number(balance.toFixed(2));

  const onSubmit = form.handleSubmit((values) => {
    const ymd = toYMD(values.transferDate);
    if (!ymd) return;
    mutate(
      {
        invoice_id: invoiceId,
        customer_id: customerId,
        amount: Number(values.amount),
        transfer_date: ymd,
        sender_bank: values.senderBank?.trim() || null,
        sender_last4: values.senderLast4?.trim() || null,
        tracking_key: values.trackingKey?.trim() || null,
        proof_file: values.proofFile ?? null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  });

  return (
    <FormDialog
      isPending={isPending}
      isDirty={form.formState.isDirty}
      open={open} onOpenChange={onOpenChange} title="Reportar transferencia" width="md">
      <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-3">
          {balanceChanged && <p role="status" className="text-sm text-muted-foreground">
            El saldo reportable cambió a {formatCurrency(balance)}. Conservamos tu captura; revisa el monto antes de enviar.
          </p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateField
              control={form.control}
              name="transferDate"
              label="Fecha"
              required
              description={`Puedes reportar transferencias de los últimos ${TRANSFER_DATE_MAX_AGE_DAYS} días.`}
              disabledMatcher={(date) => transferDateError(date) !== null}
            />
            <CurrencyField control={form.control} name="amount" label="Monto" required currency="MXN" />
          </div>
          <TextField
            control={form.control}
            name="senderBank"
            label="Banco emisor"
            placeholder="Ej. BBVA, Banorte"
          />
          <TextField
            control={form.control}
            name="senderLast4"
            label="Últimos 4 dígitos de la cuenta de origen (opcional)"
            inputMode="numeric"
            maxLength={4}
          />
          <TextField
            control={form.control}
            name="trackingKey"
            label="Clave de rastreo SPEI (opcional)"
            spellCheck={false}
          />
          <FormField
            control={form.control}
            name="proofFile"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Comprobante (PDF o imagen, opcional)</FormLabel>
                <FormControl>
                  <Input
                    key={`${invoiceId}:${customerId}`}
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={(e) => field.onChange(e.target.files?.[0] ?? null)}
                  />
                </FormControl>
                <FormDescription>Máximo {TRANSFER_PROOF_MAX_MB} MB por archivo.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={isPending} />
            {/* R9-P2: no se deshabilita por validez — al enviar, el error de
                sobrepago se muestra bajo el campo Monto en vez de un botón muerto. */}
            <Button type="submit" disabled={isPending}>
              {isPending ? <><SpinnerIcon className="h-4 w-4 mr-1.5 animate-spin" aria-hidden="true" />Enviando…</> : "Enviar reporte"}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
