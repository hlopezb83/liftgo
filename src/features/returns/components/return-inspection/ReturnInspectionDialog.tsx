import { useFormState, useWatch, type UseFormReturn } from "react-hook-form";
import { ListTruncationNotice } from "@/components/feedback/ListTruncationNotice";
import {
  SelectField,
  TextField,
  TextareaField,
  DateField,
  type SelectOption,
} from "@/components/forms/fields";
import { FormActions } from "@/components/forms/FormActions";
import { FormDialog } from "@/components/forms/FormDialog";
import { ClipboardCheck } from "@/components/icons";
import { Form } from "@/components/ui/form";
import type { Booking } from "@/features/bookings";
import type { Forklift } from "@/features/fleet";
import { STATUS_LABELS } from "@/lib/constants";
import { formatDateRange, nowMty, parseDateLocal } from "@/lib/utils";
import { FUEL_LEVEL_LABELS, FUEL_LEVELS, INSPECTION_CONDITIONS } from "../../lib/constants";
import { earliestReturnDate } from "../../lib/returnDeliveryDate";
import { DAMAGE_CONDITIONS } from "../../lib/returnInspectionSchema";
import { ReturnBookingAvailability } from "./ReturnBookingAvailability";
import type { ReturnInspectionFormValues } from "../../hooks/returnInspection/useReturnInspectionDialog";
import type { FormEvent as ReactFormEvent } from "react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: UseFormReturn<ReturnInspectionFormValues>;
  activeBookings?: Booking[];
  bookingsRaw?: Booking[];
  bookingsLoading: boolean;
  bookingsError: boolean;
  bookingsErrorValue?: unknown;
  bookingsRetrying: boolean;
  onRetryBookings: () => void;
  requestedBookingId: string | null;
  isEarlyReturn: boolean;
  forkliftMap: Map<string, Forklift>;
  isPending: boolean;
  onSubmit: (e: ReactFormEvent) => void;
  /** Hallazgo 9: el inspector se registra con el usuario autenticado; sólo un admin puede editarlo. */
  inspectorLocked?: boolean;
}

export function ReturnInspectionDialog({
  open, onOpenChange, form, activeBookings, forkliftMap, isPending, onSubmit, inspectorLocked = false,
  bookingsRaw, bookingsLoading, bookingsError, bookingsErrorValue, bookingsRetrying, onRetryBookings, requestedBookingId, isEarlyReturn,
}: Props) {
  const bookingId = useWatch({ control: form.control, name: "bookingId" });
  // R7-FE-07a (N7-UX-01): señalar la obligatoriedad ANTES del submit
  // (asterisco + descripción), no sólo aria-invalid después.
  const conditionValue = useWatch({ control: form.control, name: "condition" });
  const isDamageCondition = DAMAGE_CONDITIONS.includes(conditionValue);

  const bookingOptions: SelectOption[] =
    activeBookings?.map((b) => ({
      value: b.id,
      label: `${b.booking_number || "Reserva sin folio"} · ${forkliftMap.get(b.forklift_id)?.name || "Equipo sin nombre"} · ${b.customer_name || "Sin cliente"} · ${formatDateRange(b.start_date, b.end_date)}`,
    })) ?? [];

  const conditionOptions: SelectOption[] = INSPECTION_CONDITIONS.map((c) => ({
    value: c, label: STATUS_LABELS[c] || c,
  }));
  const fuelOptions: SelectOption[] = FUEL_LEVELS.map((l) => ({
    value: l, label: FUEL_LEVEL_LABELS[l] || l,
  }));

  const selectedBooking = bookingId ? activeBookings?.find((b) => b.id === bookingId) : undefined;

  return (
    <FormDialog
      isPending={isPending}
      isDirty={form.formState.isDirty}
      open={open}
      onOpenChange={onOpenChange}
      title="Inspección de Devolución"
      description={
        <span className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4" /> Registra el retorno del equipo y su condición
        </span>
      }
    >
      {bookingsLoading || bookingsError || !bookingOptions.length ? (
        <ReturnBookingAvailability
          isLoading={bookingsLoading}
          isError={bookingsError}
          error={bookingsErrorValue}
          isRetrying={bookingsRetrying}
          onRetry={onRetryBookings}
          onClose={() => onOpenChange(false)}
          hasRequestedBooking={!!requestedBookingId}
          isEarlyReturn={isEarlyReturn}
        />
      ) : <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-4">
          <ListTruncationNotice rows={bookingsRaw} />
          <SelectField
            control={form.control}
            name="bookingId"
            label="Reserva a Devolver"
            required
            placeholder="Seleccionar reserva lista para devolver"
            options={bookingOptions}
            description="Equipos entregados con reserva confirmada y devolución pendiente."
          />

          <DateField
            control={form.control}
            name="inspectedAt"
            disabledMatcher={[
              { after: nowMty() },
              ...(selectedBooking ? [{ before: parseDateLocal(earliestReturnDate(selectedBooking)) }] : []),
            ]}
            label="Fecha de Inspección"
            required
          />

          <SelectField
            control={form.control}
            name="condition"
            label="Condición"
            required
            options={conditionOptions}
          />

          <TextareaField
            control={form.control}
            name="damageNotes"
            label="Notas de Daños"
            required={isDamageCondition}
            placeholder="Describe cualquier daño…"
            rows={3}
            description="Obligatorio si la condición indica daño (daño menor, daño mayor o necesita reparación)."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              control={form.control}
              name="damageCost"
              label="Costo por Daños ($)"
              type="number"
              placeholder="0"
              required={isDamageCondition}
              description={
                isDamageCondition
                  ? "Obligatorio cuando la condición indica daño (usa 0 si no aplica cargo)."
                  : undefined
              }
            />
            <TextField
              control={form.control}
              name="hoursUsed"
              label="Horas de Uso"
              type="text"
              placeholder="0"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              control={form.control}
              name="fuelLevel"
              label="Nivel de Combustible"
              required
              options={fuelOptions}
              placeholder="Seleccionar"
            />
            <TextField
              control={form.control}
              name="inspectedBy"
              label="Inspeccionado Por"
              placeholder="Nombre del inspector"
              disabled={inspectorLocked}
              description={
                inspectorLocked
                  ? "Se registra automáticamente con tu usuario."
                  : "Prellenado con tu usuario; como administrador puedes registrar a otro inspector."
              }
            />
          </div>

          <ReturnInspectionServerError form={form} />
          <FormActions
            submitLabel="Completar Devolución"
            submitDisabled={!selectedBooking}
            isPending={isPending}
            onCancel={() => onOpenChange(false)}
          />
        </form>
      </Form>}
    </FormDialog>
  );
}

function ReturnInspectionServerError({ form }: { form: UseFormReturn<ReturnInspectionFormValues> }) {
  const { errors } = useFormState({ control: form.control });
  const message = errors.root?.server?.message;
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}
