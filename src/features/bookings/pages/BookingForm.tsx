import { useEffect, useId } from "react";
import { useWatch, type SubmitErrorHandler } from "react-hook-form";
import { DateRangePickerField } from "@/components/forms/DateRangePickerField";
import { SwitchField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/FormActions";
import { FormPageHeader } from "@/components/layout/FormPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form } from "@/components/ui/form";
import { CustomerSelector } from "@/features/customers";
import { ForkliftAvailabilityHelp, ForkliftSelector } from "@/features/fleet";
import { toYMD } from "@/lib/date/toYMD";
import { todayKeyMty } from "@/lib/format/dateFormats";
import { BookingDraftNotice } from "../components/BookingDraftNotice";
import { BookingFormSummary } from "../components/BookingFormSummary";
import { BookingPostDialogs } from "../components/BookingPostDialogs";
import { useBookingFormLogic } from "../hooks/bookingForm/useBookingFormLogic";
import { allowsRecurringBilling } from "../lib/recurringBillingEligibility";
import type { BookingFormInput } from "../lib/bookingFormSchema";

function summaryCustomerName(customerId: string, freeName: string, customers: ReadonlyArray<{ id: string; name: string }> | undefined) {
  if (!customerId) return freeName;
  return customers?.find((customer) => customer.id === customerId)?.name || freeName || "Cliente seleccionado";
}

const focusFirstError: SubmitErrorHandler<BookingFormInput> = (_errors, event) => {
  const form = event?.target;
  if (!(form instanceof HTMLFormElement)) return;
  // Wait for inline validation to render, including custom unregistered controls.
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')?.focus());
};

export default function BookingForm() {
  const {
    form, customers, createBooking, draft, isSubmitting, submitError,
    dateRange, forkliftId,
    availableForklifts, datesSelected,
    availabilityLoading, availabilityError, availabilityFetching, revalidateAvailability,
    onSubmit,
    postBooking, showPolicyDialog,
    handleDeliveryDone, handlePolicyDone,
    selectedForklift,
    dateRangeError,
    dateFromError,
    dateToError,
    navigate,
  } = useBookingFormLogic();
  const dateId = useId();

  // Suscripciones aisladas: cambian sin re-renderizar el árbol de la reserva.
  const [customerId, customerName, customerContact, recurringBilling] = useWatch({
    control: form.control,
    name: ["customer_id", "customer_name", "customer_contact", "recurring_billing"],
  });

  const startDate = dateRange?.from;
  const endDate = dateRange?.to;
  // B5-08: usa la misma noción de "mes calendario" que el motor de
  // facturación (rentalCalculation.ts) en vez de un umbral de 30 días fijo,
  // para que la oferta de facturación recurrente coincida con cuándo el
  // motor realmente generará al menos una línea "Renta mensual".
  const showRecurring = allowsRecurringBilling(startDate, endDate);
  useEffect(() => {
    if (!showRecurring && form.getValues("recurring_billing")) {
      form.setValue("recurring_billing", false, { shouldDirty: false, shouldValidate: false });
    }
  }, [form, showRecurring]);
  const forkliftName = selectedForklift?.name ?? "";
  const busy = isSubmitting || createBooking.isPending;
  const showPastDateWarning = (() => {
    const startYmd = toYMD(startDate);
    return startYmd !== undefined && startYmd < todayKeyMty() && !dateRangeError;
  })();

  const handleCustomerIdChange = (v: string) => {
    form.setValue("customer_id", v, { shouldDirty: true });
  };

  return (
    <PageContainer maxWidth="wide">
      <FormPageHeader title="Nueva reserva" />
      <BookingDraftNotice draft={draft} busy={busy} />
      <Form {...form}>
        <form onSubmit={form.handleSubmit((data) => onSubmit(data, forkliftName), focusFirstError)} className="group/booking-form grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <fieldset className="space-y-6 min-w-0" disabled={draft.submitBlocked || busy}>
            <BookingDetailsSection
              control={form.control}
              dateId={dateId}
              dateRange={dateRange}
              dateFromError={dateFromError}
              dateToError={dateToError}
              showPastDateWarning={showPastDateWarning}
              forkliftId={forkliftId}
              forkliftError={form.formState.errors.forklift_id?.message}
              availableForklifts={availableForklifts}
              datesSelected={datesSelected}
              availabilityLoading={availabilityLoading}
              availabilityError={availabilityError}
              availabilityFetching={availabilityFetching}
              onRevalidate={() => void revalidateAvailability()}
              showRecurring={showRecurring}
              onDateRangeSelect={(range) => form.setValue("date_range", { from: range?.from, to: range?.to }, { shouldValidate: true, shouldDirty: true })}
              onForkliftChange={(v) => form.setValue("forklift_id", v, { shouldValidate: true, shouldDirty: true })}
            />
            <CustomerSelector
              customers={customers}
              customerId={customerId ?? ""}
              customerName={customerName ?? ""}
              onCustomerIdChange={handleCustomerIdChange}
              onCustomerNameChange={(v) => form.setValue("customer_name", v, { shouldDirty: true })}
              customerContact={customerContact ?? ""}
              onCustomerContactChange={(v) => form.setValue("customer_contact", v, { shouldDirty: true })}
            />
          </fieldset>
          <aside className="sticky bottom-0 z-20 min-w-0 space-y-1 rounded-lg border bg-background/95 p-2 shadow-sm backdrop-blur max-lg:has-[[data-expanded=true]]:static max-lg:group-has-[input:focus]/booking-form:static max-lg:group-has-[textarea:focus]/booking-form:static lg:bottom-auto lg:top-16 lg:space-y-3 lg:p-4 [@media(max-height:500px)]:static" aria-label="Revisar y crear reserva">
            <BookingFormSummary
              customerName={summaryCustomerName(customerId ?? "", customerName ?? "", customers)}
              forkliftName={forkliftName}
              startDate={startDate}
              endDate={endDate}
              recurringBilling={Boolean(showRecurring && recurringBilling)}
            />
            {submitError ? <p role="alert" className="text-sm text-destructive">{submitError}</p> : null}
            <div className="max-lg:[&_button]:min-h-11">
              <FormActions submitLabel="Crear reserva" submitDisabled={draft.submitBlocked} isPending={busy} onCancel={() => navigate(-1)} />
            </div>
          </aside>
        </form>
      </Form>
      <BookingPostDialogs
        postBooking={postBooking}
        showPolicyDialog={showPolicyDialog}
        forkliftName={forkliftName}
        onDeliveryDone={handleDeliveryDone}
        onPolicyDone={handlePolicyDone}
      />
    </PageContainer>
  );
}

function BookingDetailsSection({
  control,
  dateId,
  dateRange,
  dateFromError,
  dateToError,
  showPastDateWarning,
  forkliftId,
  forkliftError,
  availableForklifts,
  datesSelected,
  availabilityLoading,
  availabilityError,
  availabilityFetching,
  onRevalidate,
  showRecurring,
  onDateRangeSelect,
  onForkliftChange,
}: {
  control: ReturnType<typeof useBookingFormLogic>["form"]["control"];
  dateId: string;
  dateRange: ReturnType<typeof useBookingFormLogic>["dateRange"];
  dateFromError: string | undefined;
  dateToError: string | undefined;
  showPastDateWarning: boolean;
  forkliftId: string;
  forkliftError: string | undefined;
  availableForklifts: ReturnType<typeof useBookingFormLogic>["availableForklifts"];
  datesSelected: boolean;
  availabilityLoading: boolean;
  availabilityError: boolean;
  availabilityFetching: boolean;
  onRevalidate: () => void;
  showRecurring: boolean;
  onDateRangeSelect: (range: ReturnType<typeof useBookingFormLogic>["dateRange"]) => void;
  onForkliftChange: (v: string) => void;
}) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Detalles de la reserva</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <DateRangePickerField
          label="Fechas de reserva"
          dateRange={dateRange}
          onSelect={onDateRangeSelect}
          required
          fromId={`${dateId}-from`}
          toId={`${dateId}-to`}
          fromError={dateFromError}
          toError={dateToError}
          helperText="La fecha final cuenta como día de renta. La siguiente reserva puede iniciar a partir del día siguiente."
        />
        {showPastDateWarning && (
          <p className="text-xs text-warning-text" role="alert">
            La fecha de inicio está en el pasado. Verifica que sea correcta antes de confirmar la reserva.
          </p>
        )}
        <ForkliftSelector
          value={forkliftId}
          onValueChange={onForkliftChange}
          availableForklifts={availableForklifts}
          datesSelected={datesSelected}
          isLoading={availabilityLoading}
          isError={availabilityError}
          isFetching={availabilityFetching}
          onRetry={onRevalidate}
          showStatus
          error={forkliftError}
        />
        <ForkliftAvailabilityHelp dateRange={dateRange} />
        {showRecurring && (
          <SwitchField
            control={control}
            name="recurring_billing"
            label="Incluir en facturación mensual"
            description="Esta reserva aparecerá en la generación mensual de borradores. Revisa y genera los periodos desde Facturas."
          />
        )}
      </CardContent>
    </Card>
  );
}
