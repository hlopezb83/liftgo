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
        <FormField
          control={form.control}
          name="includeLogistics"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox
                  id="include-logistics"
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    const on = !!checked;
                    field.onChange(on);
                    if (!on) form.setValue("logisticsCost", 0, { shouldDirty: true });
                  }}
                />
              </FormControl>
              <Label htmlFor="include-logistics" className="cursor-pointer">Incluir Servicio de Logística</Label>
            </FormItem>
          )}
        />
        {includeLogistics && (
          <FormField
            control={form.control}
            name="logisticsCost"
            render={({ field }) => (
              <FormItem className="space-y-1.5 max-w-xs">
                <FormLabel>Monto del Servicio</FormLabel>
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

        <FormField
          control={form.control}
          name="includeInsurance"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox
                  id="include-insurance"
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    const on = !!checked;
                    field.onChange(on);
                    if (!on) form.setValue("insuranceCost", 0, { shouldDirty: true });
                  }}
                />
              </FormControl>
              <Label htmlFor="include-insurance" className="cursor-pointer">Incluir Seguro</Label>
            </FormItem>
          )}
        />
        {includeInsurance && (
          <FormField
            control={form.control}
            name="insuranceCost"
            render={({ field }) => (
              <FormItem className="space-y-1.5 max-w-xs">
                <FormLabel>Monto del Seguro</FormLabel>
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
      </CardContent>
    </Card>
  );
}
