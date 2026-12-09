import { useEffect } from "react";
import { useForm, useFormState, useWatch } from "react-hook-form";
import { useAvailableForklifts } from "@/features/fleet";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { emptyBookingForm } from "../../lib/bookingDraft";
import { bookingFormSchema, type BookingFormData, type BookingFormInput } from "../../lib/bookingFormSchema";
import type { DateRange } from "react-day-picker";

export function useBookingFormState() {
  const form = useForm<BookingFormInput, unknown, BookingFormData>({
    resolver: typedZodResolver(bookingFormSchema),
    defaultValues: emptyBookingForm(),
    shouldFocusError: false,
  });

  const dateRange = useWatch({ control: form.control, name: "date_range" }) as DateRange | undefined;
  const forkliftId = useWatch({ control: form.control, name: "forklift_id" });

  const { availableForklifts, forklifts, datesSelected, dateRangeError: availabilityDateRangeError, isSuccess: availabilitySettled, isLoading: availabilityLoading, isError: availabilityError, isFetching: availabilityFetching, refetch: revalidateAvailability } =
    useAvailableForklifts(dateRange);

  // Reset forklift selection si deja de estar disponible al cambiar fechas.
  // M-16: gatear con `isSuccess` — mientras la query de disponibilidad carga,
  // `availableForklifts` es [] por defecto y el efecto borraba la selección.
  useEffect(() => {
    if (!availabilitySettled) return;
    if (forkliftId && datesSelected && !availableForklifts.some((f) => f.id === forkliftId)) {
      form.setValue("forklift_id", "");
    }
  }, [availableForklifts, forkliftId, datesSelected, availabilitySettled, form]);

  // Keep the field identity: a missing start must not invalidate the end.
  const { errors } = useFormState({ control: form.control, name: "date_range" });
  const dateRangeErrorObj = errors.date_range as
    | { message?: string; from?: { message?: string }; to?: { message?: string } }
    | undefined;
  const dateFromError = dateRangeErrorObj?.from?.message;
  const dateToError = dateRangeErrorObj?.to?.message ?? availabilityDateRangeError;
  const dateRangeError = dateFromError ?? dateToError ?? dateRangeErrorObj?.message;

  return { form, dateRange, forkliftId, availableForklifts, forklifts, datesSelected, dateRangeError, dateFromError, dateToError, revalidateAvailability, availabilityLoading, availabilityError, availabilityFetching };
}
