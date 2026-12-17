import { useEffect } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { DatePickerField } from "@/components/forms/DatePickerField";
import { DateRangePickerField } from "@/components/forms/DateRangePickerField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDofRateDate, useEffectiveExchangeRate } from "@/hooks/useEffectiveExchangeRate";
import { APP_CONFIG } from "@/lib/config";
import { useFormErrorTarget } from "@/lib/forms/formErrorTargets";
import { BANXICO_DOF_SERIES_ID } from "@/lib/fx/exchangeRateRpc";
import { resolveValidUntil } from "../../hooks/quoteForm/quoteFormPayload";
import type { QuoteFormInput, QuoteFormValues } from "../../lib/quoteFormSchema";
import type { DateRange } from "react-day-picker";

type QuoteForm = UseFormReturn<QuoteFormInput, unknown, QuoteFormValues>;

interface Props {
  form: QuoteForm;
  isRental: boolean;
}

export function QuoteDetailsCard({ form, isRental }: Props) {
  const fromId = useFormErrorTarget("dateRange.from");
  const toId = useFormErrorTarget("dateRange.to");
  const dateErrors = form.formState.errors.dateRange;
  // A5-02: sólo hay TC cuando la cotización no es en pesos.
  const [currency = "MXN", tipoCambio = 1] = useWatch({
    control: form.control,
    name: ["currency", "tipoCambio"],
  });
  const hasSavedValidRate =
    typeof tipoCambio === "number" && Number.isFinite(tipoCambio) && tipoCambio > 0 && tipoCambio !== 1;
  const banxicoFx = useEffectiveExchangeRate({
    currency,
    seriesId: BANXICO_DOF_SERIES_ID,
    enabled: currency === "USD" && !hasSavedValidRate,
  });
  const dofDateLabel = formatDofRateDate(banxicoFx.rateDate);

  useEffect(() => {
    if (currency !== "USD" || banxicoFx.rate === null) return;
    if (form.getFieldState("tipoCambio").isDirty) return;
    if (hasSavedValidRate) return;
    form.setValue("tipoCambio", banxicoFx.rate, { shouldDirty: false, shouldValidate: true });
  }, [currency, hasSavedValidRate, banxicoFx.rate, form]);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Detalles de Cotización</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {isRental && (
          <FormField
            control={form.control}
            name="dateRange"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <DateRangePickerField
                    label="Periodo de Renta"
                    dateRange={field.value as DateRange | undefined}
                    onSelect={(v) => {
                      field.onChange(v);
                      // R13-P2-03: el payload coacciona la vigencia a
                      // max(vigencia, fin del periodo). Sin esto el campo
                      // visible quedaba desincronizado con lo que se guarda.
                      const synced = resolveValidUntil(form.getValues("validUntil"), v?.to);
                      if (synced) form.setValue("validUntil", synced, { shouldValidate: true });
                    }}
                    required
                    fromId={fromId}
                    toId={toId}
                    fromError={dateErrors?.from?.message}
                    toError={dateErrors?.to?.message}
                    error={dateErrors?.message}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="currency"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormLabel>Moneda</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    {APP_CONFIG.CURRENCY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="taxRate"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormLabel>IVA</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl><SelectTrigger><SelectValue>{field.value === "11" ? "11% (Obsoleto)" : undefined}</SelectValue></SelectTrigger></FormControl>
                  <SelectContent>
                    {APP_CONFIG.TAX_RATE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="validUntil"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <DatePickerField
                    label="Válida Hasta"
                    date={field.value}
                    onSelect={(d) => form.setValue("validUntil", d, { shouldDirty: true, shouldValidate: true })}
                    placeholder="Seleccionar fecha"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        {currency !== "MXN" && (
          <FormField
            control={form.control}
            name="tipoCambio"
            render={({ field }) => (
              <FormItem className="space-y-1.5 max-w-xs">
                <FormLabel>Tipo de Cambio (MXN por {currency})</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.0001"
                    placeholder="0.0000"
                    className="tabular-nums"
                    value={field.value || ""}
                    onChange={(e) => field.onChange(Number(e.target.value) || 0)}
                  />
                </FormControl>
                {currency === "USD" && banxicoFx.rate !== null && dofDateLabel ? (
                  <Badge variant="secondary" className="font-normal text-xs w-fit">
                    DOF Banxico · {dofDateLabel}
                  </Badge>
                ) : null}
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </CardContent>
    </Card>
  );
}
