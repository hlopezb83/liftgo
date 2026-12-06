import { parseISO } from "date-fns";
import { DatePickerField } from "@/components/forms/DatePickerField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toYMD } from "@/lib/format/dateFormats";
import type { ContractFormValues } from "../lib/contractFormSchema";
import type { Control } from "react-hook-form";

type Option = { id: string; name: string };
type Ctrl = Control<ContractFormValues>;


export function GeneralInfoCard({ control, customers, forklifts, linkedToBooking = false }: { control: Ctrl; customers: Option[]; forklifts: Option[]; linkedToBooking?: boolean }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Información General</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField control={control} name="customer_id" render={({ field }) => (
            <FormItem>
              <FormLabel>Cliente *</FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={linkedToBooking}>
                <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar cliente" /></SelectTrigger></FormControl>
                <SelectContent>
                  {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="forklift_id" render={({ field }) => (
            <FormItem>
              <FormLabel>Equipo *</FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={linkedToBooking}>
                <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar equipo" /></SelectTrigger></FormControl>
                <SelectContent>
                  {forklifts.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
          {linkedToBooking && (
            <p className="sm:col-span-2 -mt-2 text-xs text-muted-foreground">
              El cliente y el equipo se mantienen ligados a la reserva seleccionada.
            </p>
          )}
          <FormField control={control} name="start_date" render={({ field, fieldState }) => (
            <FormItem>
              <DatePickerField
                label="Fecha de Inicio"
                date={field.value ? parseISO(field.value) : undefined}
                onSelect={(d) => field.onChange(d ? toYMD(d) : "")}
                placeholder="Seleccionar fecha"
                error={fieldState.error?.message}
              />
            </FormItem>
          )} />
          <FormField control={control} name="end_date" render={({ field, fieldState }) => (
            <FormItem>
              <DatePickerField
                label="Fecha de Fin"
                date={field.value ? parseISO(field.value) : undefined}
                onSelect={(d) => field.onChange(d ? toYMD(d) : "")}
                placeholder="Seleccionar fecha"
                error={fieldState.error?.message}
              />
            </FormItem>
          )} />
        </div>
      </CardContent>
    </Card>
  );
}

export function RatesCard({ control }: { control: Ctrl }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Tarifas y Depósito</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <FormField control={control} name="daily_rate" render={({ field }) => (
            <FormItem><FormLabel>Diaria</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={control} name="weekly_rate" render={({ field }) => (
            <FormItem><FormLabel>Semanal</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={control} name="monthly_rate" render={({ field }) => (
            <FormItem><FormLabel>Mensual</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={control} name="deposit_amount" render={({ field }) => (
            <FormItem><FormLabel>Depósito</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
        </div>
      </CardContent>
    </Card>
  );
}

export function UsageConditionsCard({ control }: { control: Ctrl }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Condiciones de Uso</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField control={control} name="usage_location" render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <FormLabel>Ubicación de Uso del Equipo</FormLabel>
              <FormControl><Input placeholder="Dirección donde operará el montacargas" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="max_hours_per_month" render={({ field }) => (
            <FormItem><FormLabel>Horas Máximas por Mes</FormLabel><FormControl><Input type="number" placeholder="Ej. 200" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={control} name="extra_hour_rate" render={({ field }) => (
            <FormItem><FormLabel>Tarifa por Hora Extra ($)</FormLabel><FormControl><Input type="number" step="0.01" placeholder="Ej. 150.00" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={control} name="payment_frequency" render={({ field }) => (
            <FormItem>
              <FormLabel>Frecuencia de Pago</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                <SelectContent>
                  <SelectItem value="Diario">Diario</SelectItem>
                  <SelectItem value="Semanal">Semanal</SelectItem>
                  <SelectItem value="Mensual">Mensual</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="late_interest_rate" render={({ field }) => (
            <FormItem>
              <FormLabel>Interés Moratorio (%)</FormLabel>
              <FormControl><Input type="number" step="0.1" placeholder="Ej. 5" {...field} /></FormControl>
              {Number(field.value) === 0 && field.value !== "" && (
                <FormDescription>
                  Se imprimirá 0% de interés moratorio en el contrato y en el pagaré.
                </FormDescription>
              )}
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="contract_city" render={({ field }) => (
            <FormItem>
              <FormLabel>Ciudad del Contrato</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>
      </CardContent>
    </Card>
  );
}

export function TermsAndSignaturesCard({ control }: { control: Ctrl }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Términos y Firmas</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <FormField control={control} name="terms_text" render={({ field }) => (
          <FormItem>
            <FormLabel>Términos y Condiciones</FormLabel>
            <FormControl><Textarea rows={10} placeholder="Se cargará automáticamente al seleccionar cliente y equipo…" {...field} /></FormControl>
            <p className="text-xs text-muted-foreground">Los términos automáticos siguen los importes y fechas. Si los editas manualmente, revisa el texto antes de guardar.</p>
            <FormMessage />
          </FormItem>
        )} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField control={control} name="signed_by" render={({ field }) => (
            <FormItem>
              <FormLabel>Firmado por</FormLabel>
              <FormControl><Input placeholder="Nombre del firmante" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="witness_1" render={({ field }) => (
            <FormItem>
              <FormLabel>Testigo 1</FormLabel>
              <FormControl><Input placeholder="Nombre del testigo" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={control} name="witness_2" render={({ field }) => (
            <FormItem>
              <FormLabel>Testigo 2</FormLabel>
              <FormControl><Input placeholder="Nombre del testigo" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>
        <FormField control={control} name="notes" render={({ field }) => (
          <FormItem>
            <FormLabel>Notas</FormLabel>
            <FormControl><Textarea rows={2} {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </CardContent>
    </Card>
  );
}
