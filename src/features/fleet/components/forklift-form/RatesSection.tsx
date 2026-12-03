import { useFormContext } from "react-hook-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { ForkliftFormData } from "../../lib/forkliftFormSchema";

export function RatesSection() {
  const { control } = useFormContext<ForkliftFormData>();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Tarifas y Costos</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField control={control} name="daily_rate" render={({ field }) => (
          <FormItem><FormLabel>Tarifa Diaria ($)</FormLabel><FormControl><Input type="number" inputMode="decimal" placeholder="150" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={control} name="weekly_rate" render={({ field }) => (
          <FormItem><FormLabel>Tarifa Semanal ($)</FormLabel><FormControl><Input type="number" inputMode="decimal" placeholder="750" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={control} name="monthly_rate" render={({ field }) => (
          <FormItem><FormLabel>Tarifa Mensual ($)</FormLabel><FormControl><Input type="number" inputMode="decimal" placeholder="2500" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={control} name="acquisition_cost" render={({ field }) => (
          <FormItem className="border-t pt-4 sm:col-span-3"><FormLabel>Costo de Adquisición ($)</FormLabel><FormControl><Input type="number" inputMode="decimal" placeholder="250000" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
      </CardContent>
    </Card>
  );
}
