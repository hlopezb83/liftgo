import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { QuoteFormInput, QuoteFormValues } from "../../lib/quoteFormSchema";
import type { UseFormReturn } from "react-hook-form";

type QuoteForm = UseFormReturn<QuoteFormInput, unknown, QuoteFormValues>;

interface Props {
  form: QuoteForm;
  includeLogistics: boolean;
  includeInsurance: boolean;
}

/**
 * Servicios adicionales de la cotización (logística y seguro). Cada uno es
 * una casilla + monto que se convierte en una partida propia del desglose.
 */
export function LogisticsCard({ form, includeLogistics, includeInsurance }: Props) {
  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <ServiceCharge form={form} active={includeLogistics} name="includeLogistics" cost="logisticsCost"
          id="include-logistics" label="Incluir Servicio de Logística" amountLabel="Monto del Servicio" />
        <ServiceCharge form={form} active={includeInsurance} name="includeInsurance" cost="insuranceCost"
          id="include-insurance" label="Incluir Seguro" amountLabel="Monto del Seguro" />
      </CardContent>
    </Card>
  );
}

function ServiceCharge({ form, active, name, cost, id, label, amountLabel }: {
  form: QuoteForm;
  active: boolean;
  name: "includeLogistics" | "includeInsurance";
  cost: "logisticsCost" | "insuranceCost";
  id: string;
  label: string;
  amountLabel: string;
}) {
  return (
    <>
      <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2 space-y-0">
            <FormControl>
              <Checkbox
                id={id}
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(!!checked);
                  if (!checked) form.setValue(cost, 0, { shouldDirty: true });
                }}
              />
            </FormControl>
            <Label htmlFor={id} className="cursor-pointer">{label}</Label>
          </FormItem>
        )}
      />
      {active && (
        <FormField
          control={form.control}
          name={cost}
          render={({ field }) => (
            <FormItem className="space-y-1.5 max-w-xs">
              <FormLabel>{amountLabel}</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={field.value || ""}
                  onChange={(e) => field.onChange(Number(e.target.value) || 0)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </>
  );
}
