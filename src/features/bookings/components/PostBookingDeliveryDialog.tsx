import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { CheckboxField, DateField, NumberField, TextField, TextareaField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FleetIcon, SuccessIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { deliveryBookingDateError, useCreateDelivery } from "@/features/deliveries";
import { useHasModuleAccess } from "@/hooks/rbac";
import { formatMtyCalendarDate } from "@/lib/date/mtyCalendarDate";
import { toYMD } from "@/lib/date/toYMD";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { notifySuccess } from "@/lib/ui/appFeedback";
import { nowMty, parseDateLocal } from "@/lib/utils";

interface PostBookingDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  forkliftId: string;
  forkliftName: string;
  startDate: string;
  endDate: string;
  customerAddress: string | null;
  onSkip: () => void;
  currentIndex?: number;
  totalCount?: number;
  allowScheduling?: boolean;
}

function confirmationTitle(canSchedule: boolean, currentIndex: number, totalCount: number) {
  if (totalCount <= 1) return "Reserva Creada";
  return `${canSchedule ? "Entrega" : "Reserva"} ${currentIndex + 1} de ${totalCount}`;
}

function confirmationDescription(canSchedule: boolean, forkliftName: string) {
  if (!canSchedule) return "La reserva está creada. Despacho coordinará la entrega.";
  return `¿Deseas programar la entrega de ${forkliftName || "el equipo"}?`;
}

const schema = z.object({
  scheduledDate: z.date({ error: "Fecha requerida" }),
  alreadyCompleted: z.boolean().default(false),
  address: z.string().default(""),
  driverName: z.string().default(""),
  driverPhone: z.string().default(""),
  scheduledTime: z.string().default(""),
  hoursReading: z.number().min(0).nullable().default(null),
  notes: z.string().default(""),
  // Bug 3: justificación cuando nace completada sin operador (sin firma aquí).
  noEvidenceReason: z.string().default(""),
}).superRefine((values, ctx) => {
  // Bug 3: histórico sin operador → exigir justificación breve.
  if (values.alreadyCompleted && !values.driverName.trim() && !values.noEvidenceReason.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["noEvidenceReason"],
      message: "Sin operador ni firma: escribe quién autorizó o por qué se registra así",
    });
  }
  // La DB rechaza entregas programadas en el pasado salvo que ya estén
  // completadas. Validamos aquí para mostrar el error en el campo.
  if (values.alreadyCompleted) return;
  const day = new Date(values.scheduledDate); day.setHours(0, 0, 0, 0);
  const today = nowMty(); today.setHours(0, 0, 0, 0);
  if (day.getTime() < today.getTime()) {
    ctx.addIssue({
      code: "custom",
      path: ["scheduledDate"],
      message: "La fecha es pasada: ajústala o marca “Ya se realizó”",
    });
  }
});
type FormValues = z.input<typeof schema>;

export function PostBookingDeliveryDialog({
  open, onOpenChange, bookingId, forkliftId, forkliftName, startDate, endDate, customerAddress, onSkip,
  currentIndex = 0, totalCount = 1, allowScheduling = true,
}: PostBookingDeliveryDialogProps) {
  const [isPending, setIsPending] = useState(false);
  const hasDeliveryAccess = useHasModuleAccess("Entregas", "full");
  const canSchedule = allowScheduling && hasDeliveryAccess;

  return (
    <FormDialog
      isPending={isPending}
      open={open}
      onOpenChange={onOpenChange}
      width="md"
      title={confirmationTitle(canSchedule, currentIndex, totalCount)}
      description={
        <span className="flex items-start gap-2">
          <SuccessIcon className="h-4 w-4 text-success mt-0.5 shrink-0" />
          {/* GUI-FE-11c (G-ADM-08 residual): fallback si no hay nombre de equipo. */}
          <span>{confirmationDescription(canSchedule, forkliftName)}</span>
        </span>
      }
    >
      {open && (
        <PostBookingDeliveryDialogBody
          key={`${bookingId}:${startDate}:${customerAddress ?? ""}`}
          bookingId={bookingId}
          forkliftId={forkliftId}
          startDate={startDate}
          endDate={endDate}
          customerAddress={customerAddress}
          onSkip={onSkip}
          canSchedule={canSchedule}
          onPendingChange={setIsPending}
        />
      )}
    </FormDialog>
  );
}

interface PostBookingDeliveryDialogBodyProps {
  bookingId: string;
  forkliftId: string;
  startDate: string;
  endDate: string;
  customerAddress: string | null;
  onSkip: () => void;
  canSchedule: boolean;
  onPendingChange: (pending: boolean) => void;
}

function PostBookingDeliveryDialogBody({
  bookingId, forkliftId, startDate, endDate, customerAddress, onSkip, canSchedule, onPendingChange,
}: PostBookingDeliveryDialogBodyProps) {
  const createDelivery = useCreateDelivery();
  const [showForm, setShowForm] = useState(false);

  const bookingStart = parseDateLocal(startDate);
  const startOfToday = nowMty(); startOfToday.setHours(0, 0, 0, 0);
  const startIsPast = !!bookingStart && bookingStart.getTime() < startOfToday.getTime();
  const defaultDate = useMemo(() => {
    const start = parseDateLocal(startDate);
    const todayStart = nowMty(); todayStart.setHours(0, 0, 0, 0);
    if (!start || start.getTime() < todayStart.getTime()) return nowMty();
    return start;
  }, [startDate]);

  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: {
      scheduledDate: defaultDate, alreadyCompleted: false,
      address: customerAddress || "", driverName: "", driverPhone: "",
      scheduledTime: "", hoursReading: null, notes: "", noEvidenceReason: "",
    },
  });

  // Bug 3: histórico sin operador → pedir justificación de evidencia.
  const watchedCompleted = useWatch({ control: form.control, name: "alreadyCompleted" });
  const watchedDriver = useWatch({ control: form.control, name: "driverName" });

  const handleSchedule = form.handleSubmit((values) => {
    if (!canSchedule || createDelivery.isPending) return;
    const dateError = startDate && endDate
      ? deliveryBookingDateError("delivery", toYMD(values.scheduledDate), {
          start_date: startDate,
          end_date: endDate,
        })
      : null;
    if (dateError) {
      form.setError("scheduledDate", { type: "manual", message: dateError });
      return;
    }
    onPendingChange(true);
    createDelivery.mutate(
      {
        forklift_id: forkliftId,
        booking_id: bookingId,
        scheduled_date: toYMD(values.scheduledDate),
        status: values.alreadyCompleted ? "completed" : "scheduled",
        // Bugs 1-2: completed_at lo sella el trigger de DB con el reloj del
        // servidor (el reloj del navegador producía timestamps < created_at).
        // Bug 3: histórico sin operador → guardar la justificación capturada.
        completed_no_evidence_reason:
          values.alreadyCompleted && !values.driverName.trim() && values.noEvidenceReason.trim()
            ? values.noEvidenceReason.trim()
            : null,
        scheduled_time: values.scheduledTime || null,
        address: values.address || null,
        driver_name: values.driverName || null,
        driver_phone: values.driverPhone || null,
        notes: values.notes || null,
        type: "delivery",
        hours_reading: values.hoursReading,
      },
      {
        onSettled: () => onPendingChange(false),
        onSuccess: () => { notifySuccess("Entrega programada"); onSkip(); },
      }
    );
  });

  if (!canSchedule) {
    return (
      <FormDialogFooter>
        <Button onClick={onSkip}>Continuar</Button>
      </FormDialogFooter>
    );
  }

  if (!showForm) {
    return (
      <FormDialogFooter className="flex-col gap-2 sm:flex-col">
        <Button className="w-full" onClick={() => setShowForm(true)}>
          <FleetIcon className="h-4 w-4 mr-2" /> Programar entrega
        </Button>
        <Button variant="outline" className="w-full" onClick={onSkip}>Omitir por Ahora</Button>
      </FormDialogFooter>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={handleSchedule} className="space-y-4">
        {startIsPast && (
          <p className="text-sm text-muted-foreground">
            La reserva inició el {formatMtyCalendarDate(bookingStart)}; ajusta la fecha o marca que ya se realizó.
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DateField control={form.control} name="scheduledDate" label="Fecha de Entrega" required />
          <div className="text-sm"><p className="text-muted-foreground">Tipo</p><p className="font-medium">Entrega</p></div>
        </div>
        <CheckboxField
          control={form.control}
          name="alreadyCompleted"
          label="Ya se realizó"
          description="Registra la entrega como completada (permite fechas pasadas)."
        />
        <TextField control={form.control} name="address" label="Dirección de Entrega" placeholder="Ingresa la dirección" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextField control={form.control} name="driverName" label="Nombre del Operador" placeholder="Opcional" />
          <TextField control={form.control} name="driverPhone" label="Teléfono del Operador" placeholder="Opcional" type="tel" />
        </div>
        {/* Bug 3: histórico sin operador ni firma → justificación obligatoria. */}
        {watchedCompleted && !watchedDriver?.trim() && (
          <TextareaField
            control={form.control}
            name="noEvidenceReason"
            label="Justificación (sin operador ni firma)"
            rows={2}
            placeholder="Ej: Autorizó el supervisor Juan Pérez por teléfono"
            description="La entrega quedará completada sin evidencia operativa; registra quién la autorizó."
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextField control={form.control} name="scheduledTime" label="Hora Programada" type="time" />
          <NumberField control={form.control} name="hoursReading" label="Horómetro (hrs)" min={0} step={0.1} placeholder="Ej: 1250" />
        </div>
        <TextareaField control={form.control} name="notes" label="Notas" rows={2} placeholder="Notas de entrega opcionales" />

        <FormDialogFooter className="flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={onSkip}>Omitir</Button>
          <Button type="submit" disabled={createDelivery.isPending}>
            {createDelivery.isPending ? "Programando…" : "Programar entrega"}
          </Button>
        </FormDialogFooter>
      </form>
    </Form>
  );
}
