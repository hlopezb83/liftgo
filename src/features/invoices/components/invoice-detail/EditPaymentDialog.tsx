import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { BlockedActionNotice } from "@/components/feedback/BlockedActionNotice";
import {
  CurrencyField,
  DateField,
  NumberField,
  SelectField,
  TextField,
  TextareaField,
} from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { BanxicoRateSuggestion } from "@/components/fx/BanxicoRateSuggestion";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { formatDofRateDate, useEffectiveExchangeRate } from "@/hooks/useEffectiveExchangeRate";
import { toYMD } from "@/lib/date/toYMD";
import { FORMA_PAGO } from "@/lib/domain/satCatalogs";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { BANXICO_DOF_SERIES_ID } from "@/lib/fx/exchangeRateRpc";
import { describeBusinessBlock } from "@/lib/rules/businessBlocks";
import { positiveAmount, positiveAmountCoerced } from "@/lib/schemas";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { nowMty } from "@/lib/utils";
import { useUpdatePayment, type Payment } from "../../hooks/usePayments";
import { PAYMENT_METHODS, satCodeForMethod } from "../../lib/paymentMethods";
import { buildPaymentResetValues, validateAndBuildPaymentPatch } from "../../lib/paymentValidation";

const schema = z.object({
  amount: positiveAmount("Monto inválido"),
  // R10 Bloque 8.1: fecha de pago no puede ser futura.
  date: z.date().refine((d) => (toYMD(d) ?? "") <= toYMD(nowMty()), {
    message: "La fecha del pago no puede ser futura.",
  }),
  method: z.string().min(1),
  paymentFormSat: z.string(),
  exchangeRate: positiveAmountCoerced("Tipo de cambio inválido").default(1),
  reference: z.string().default(""),
  notes: z.string().default(""),
});


type FormValues = z.input<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment;
  /** Saldo pendiente en moneda de factura (ya incluye este pago). */
  balance: number;
  invoiceCurrency?: string | null;
  invoiceExchangeRate?: number | string | null;
}

type SessionDialogState = { isPending: boolean; isDirty: boolean };

export function EditPaymentDialog({ open, onOpenChange, payment, balance, invoiceCurrency, invoiceExchangeRate }: Props) {
  const [dialogState, setDialogState] = useState<SessionDialogState>({ isPending: false, isDirty: false });

  return (
    <FormDialog
      isPending={open && dialogState.isPending}
      isDirty={open && dialogState.isDirty}
      open={open}
      onOpenChange={onOpenChange}
      title="Editar pago"
      width="md"
    >
      {open ? (
        <EditPaymentSession
          key={payment.id}
          onOpenChange={onOpenChange}
          payment={payment}
          balance={balance}
          invoiceCurrency={invoiceCurrency}
          invoiceExchangeRate={invoiceExchangeRate}
          onDialogStateChange={setDialogState}
        />
      ) : null}
    </FormDialog>
  );
}

function EditPaymentSession({
  onOpenChange,
  payment,
  balance,
  invoiceCurrency,
  invoiceExchangeRate,
  onDialogStateChange,
}: Omit<Props, "open"> & { onDialogStateChange: (state: SessionDialogState) => void }) {
  const updatePayment = useUpdatePayment();
  const repStatus = payment.rep_cfdi_status as string | null;
  const isRepStamped = repStatus === "stamped" || repStatus === "stamping";
  const paymentCurrency = (payment.currency ?? invoiceCurrency ?? "MXN").toUpperCase();
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: buildPaymentResetValues(payment, paymentCurrency),
  });

  useEffect(() => {
    onDialogStateChange({ isPending: updatePayment.isPending, isDirty: form.formState.isDirty });
  }, [onDialogStateChange, updatePayment.isPending, form.formState.isDirty]);

  useEffect(() => () => onDialogStateChange({ isPending: false, isDirty: false }), [onDialogStateChange]);

  const selectedMethod = useWatch({ control: form.control, name: "method" });
  const watchedDate = useWatch({ control: form.control, name: "date" });
  const watchedExchangeRate = useWatch({ control: form.control, name: "exchangeRate" });
  const banxicoFx = useEffectiveExchangeRate({
    currency: paymentCurrency,
    date: watchedDate ?? payment.payment_date,
    seriesId: BANXICO_DOF_SERIES_ID,
    enabled: paymentCurrency !== "MXN" && !isRepStamped,
  });
  const dofDateLabel = formatDofRateDate(banxicoFx.rateDate);

  const onSubmit = (values: z.output<typeof schema>) => {
    const result = validateAndBuildPaymentPatch(
      values, payment, balance, isRepStamped, paymentCurrency, invoiceCurrency, invoiceExchangeRate,
    );
    if (!result.ok) {
      notifyValidation({ message: result.message });
      return;
    }
    updatePayment.mutate(result.patch as never, {
      onSuccess: () => {
        notifySuccess("Pago actualizado");
        onOpenChange(false);
      },
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
          {isRepStamped ? (
            <BlockedActionNotice block={describeBusinessBlock("payment_rep_stamped_locked")} />
          ) : null}
          <CurrencyField control={form.control} name="amount" label="Monto" currency={paymentCurrency as "MXN" | "USD"} required disabled={isRepStamped} />
          <DateField
            control={form.control}
            name="date"
            label="Fecha"
            required
            disabledMatcher={isRepStamped ? () => true : { after: nowMty() }}
          />
          <SelectField
            control={form.control}
            name="method"
            label="Método de Pago"
            required
            options={PAYMENT_METHODS.map(({ value, label }) => ({ value, label }))}
            disabled={isRepStamped}
            onValueChange={(method) => {
              // Suggest only on an actual method change, never on save or a
              // same-method selection that would erase an explicit 28/29.
              if (!isRepStamped && method && method !== selectedMethod) {
                form.setValue("paymentFormSat", satCodeForMethod(method), { shouldDirty: true, shouldValidate: true });
              }
            }}
          />
          <SelectField
            control={form.control}
            name="paymentFormSat"
            label="Forma de pago SAT"
            options={FORMA_PAGO.map(({ code, label }) => ({ value: code, label }))}
            disabled={isRepStamped}
            description={isRepStamped ? undefined : "Revisa la clave del comprobante; tarjeta admite crédito, débito o servicios."}
          />
          <div className="space-y-1.5">
            <NumberField
              control={form.control}
              name="exchangeRate"
              label="Tipo de cambio"
              step={0.0001}
              nullOnEmpty={false}
              disabled={isRepStamped || paymentCurrency === "MXN"}
            />
            <BanxicoRateSuggestion
              visible={paymentCurrency !== "MXN" && !isRepStamped}
              rate={banxicoFx.rate}
              dofDateLabel={dofDateLabel}
              watchedRate={watchedExchangeRate}
              onUseSuggested={(rate) => form.setValue("exchangeRate", rate, { shouldDirty: true, shouldValidate: true })}
            />
          </div>
          <TextField
            control={form.control}
            name="reference"
            label="Referencia"
            placeholder="Número de referencia bancaria"
          />
          <TextareaField control={form.control} name="notes" label="Notas" rows={2} />

          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={updatePayment.isPending} />
            <Button type="submit" disabled={updatePayment.isPending}>
              {updatePayment.isPending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
  );
}
