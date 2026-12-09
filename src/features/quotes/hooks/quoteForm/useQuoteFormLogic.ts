import { useParams } from "@tanstack/react-router";
import { useMemo } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useConfirm } from "@/components/feedback/useConfirm";
import { useCustomers } from "@/features/customers";
import { useEquipmentModels } from "@/features/fleet";
import { useInitialRecordVersion } from "@/hooks/useInitialRecordVersion";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { computeTotals, type LineItem } from "@/lib/domain/invoiceHelpers";
import { hasLegacyVat, LEGACY_VAT_MESSAGE } from "@/lib/fiscal/legacyVat";
import { notifyError, notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { preserveQuoteChargeIdentities, quoteChargePreview } from "../../lib/quoteChargeIdentity";
import { useQuote, useCreateQuote, useUpdateQuote } from "../useQuotes";
import { unchangedHistoricalQuoteFiscal, preserveHistoricalQuoteFiscal } from "./legacyQuoteFiscal";
import { buildSaleItems, buildRentalItems } from "./quoteFormBuilders";
import { buildQuotePayload } from "./quoteFormPayload";
import { EMPTY_RENTAL_LINE, EMPTY_SALE_LINE, hasQuoteTypeData, useQuoteForm } from "./useQuoteForm";
import { useQuotePrefillValues } from "./useQuotePrefill";
import type { QuoteFormInput, QuoteFormValues } from "../../lib/quoteFormSchema";

function useQuoteTypeChange(form: UseFormReturn<QuoteFormInput, unknown, QuoteFormValues>) {
  const confirm = useConfirm();
  return async (type: string) => {
    const t = (type === "sale" ? "sale" : "rental") as "rental" | "sale";
    const values = form.getValues();
    if (t === values.quoteType) return;
    if (hasQuoteTypeData(values) && !await confirm({
      title: "¿Cambiar el tipo de cotización?",
      description: "Se perderán las partidas, fechas de renta, logística y seguro capturados.",
      confirmLabel: "Cambiar y limpiar partidas", cancelLabel: "Seguir editando", destructive: true,
    })) return;
    form.setValue("quoteType", t, { shouldDirty: true });
    form.setValue("rentalLines", [{ ...EMPTY_RENTAL_LINE }], { shouldDirty: true });
    form.setValue("saleLines", [{ ...EMPTY_SALE_LINE }], { shouldDirty: true });
    form.setValue("dateRange", undefined, { shouldDirty: true });
    form.setValue("includeLogistics", false, { shouldDirty: true });
    form.setValue("logisticsCost", 0, { shouldDirty: true });
    form.setValue("includeInsurance", false, { shouldDirty: true });
    form.setValue("insuranceCost", 0, { shouldDirty: true });
  };
}

function quoteInitialState(id: string | undefined, quote: ReturnType<typeof useQuote>, models: ReturnType<typeof useEquipmentModels>, prefill: QuoteFormValues | undefined) {
  const useQuoteQuery = quote.isError || !quote.data;
  return {
    initialRecordReady: !id || Boolean(prefill),
    recordNotFound: quote.isSuccess && !quote.data,
    readQuery: useQuoteQuery ? quote : models,
    readEntity: useQuoteQuery ? "la cotización" : "los modelos de equipo",
    submitBlocked: Boolean(id) && (!quote.data || !prefill),
  };
}

export function useQuoteFormLogic() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigateTransition();
  const customerListQuery = useCustomers();
  const customers = customerListQuery.data;
  const quoteQuery = useQuote(id);
  const { data: existingQuote, isSuccess: quoteSuccess } = quoteQuery;
  const modelsQuery = useEquipmentModels();
  const { data: equipmentModels, isLoading: equipmentModelsLoading, isSuccess: modelsSuccess } = modelsQuery;
  const createQuote = useCreateQuote();
  const updateQuote = useUpdateQuote();

  const quoteVersion = useInitialRecordVersion(id, existingQuote?.id, existingQuote?.version);


  // R9-P0 (BL-R8-08): valores reactivos memoizados por quoteId — ver
  // `useQuotePrefillValues`. Se calculan ANTES de `useQuoteForm` para
  // pasarlos como opción `values` de RHF (reemplaza el `form.reset()`
  // one-shot del useEffect anterior, no determinista en navegación SPA).
  const prefillValues = useQuotePrefillValues({
    recordId: id, existingQuote, equipmentModels, quoteReady: quoteSuccess, modelsReady: modelsSuccess,
  });
  const form = useQuoteForm(prefillValues, !!id);
  const initialState = quoteInitialState(id, quoteQuery, modelsQuery, prefillValues);
  const handleTypeChange = useQuoteTypeChange(form);

  // P1-3: una cotización aceptada (o ya convertida a booking) no puede cambiar
  // de montos — el cliente ya firmó esas cifras. V3-3: la DB tampoco permite
  // rechazarla una vez aceptada; las salidas son cancelarla (solo admin) o
  // crear una versión nueva.
  const isAmountLocked =
    !!existingQuote && (existingQuote.status === "accepted" || !!existingQuote.accepted_at);

  // Suscripciones granulares — evita re-renders globales del form.
  const quoteType = useWatch({ control: form.control, name: "quoteType" });
  const rentalLines = useWatch({ control: form.control, name: "rentalLines" });
  const saleLines = useWatch({ control: form.control, name: "saleLines" });
  const dateRange = useWatch({ control: form.control, name: "dateRange" });
  const taxRate = useWatch({ control: form.control, name: "taxRate" });
  const currency = useWatch({ control: form.control, name: "currency" });
  const includeLogistics = useWatch({ control: form.control, name: "includeLogistics" });
  const logisticsCost = useWatch({ control: form.control, name: "logisticsCost" });
  const includeInsurance = useWatch({ control: form.control, name: "includeInsurance" });
  const insuranceCost = useWatch({ control: form.control, name: "insuranceCost" });

  const startDate = dateRange?.from;
  const endDate = dateRange?.to;

  const existingLineItems = existingQuote?.line_items;
  const generated = useMemo(() => {
    if (!equipmentModels) return { items: [], chargeIdentityError: null };
    let items: LineItem[];
    if (quoteType === "sale") {
      items = buildSaleItems(saleLines ?? [], equipmentModels);
    } else {
      if (!startDate || !endDate) return { items: [], chargeIdentityError: null };
      items = buildRentalItems(rentalLines ?? [], equipmentModels, startDate, endDate);
    }
    const logisticsAmount = logisticsCost ?? 0;
    const insuranceAmount = insuranceCost ?? 0;
    if (includeLogistics && logisticsAmount > 0) {
      items.push({ line_kind: "charge", charge_kind: "logistics", description: "Servicio de Logística", quantity: 1, unit_price: logisticsAmount, total: logisticsAmount });
    }
    if (includeInsurance && insuranceAmount > 0) {
      items.push({ line_kind: "charge", charge_kind: "insurance", description: "Seguro", quantity: 1, unit_price: insuranceAmount, total: insuranceAmount });
    }
    return quoteChargePreview(items, existingLineItems);
  }, [existingLineItems, quoteType, saleLines, rentalLines, equipmentModels, startDate, endDate,
      includeLogistics, logisticsCost, includeInsurance, insuranceCost]);

  const lineItems = generated.items;
  const chargeIdentityError = generated.chargeIdentityError;
  const { subtotal, taxAmount, total } = computeTotals(lineItems, Number(taxRate) || 0);

  const isPending = createQuote.isPending || updateQuote.isPending;
  useUnsavedChangesGuard(form.formState.isDirty && !isPending);

  const onValid = (values: QuoteFormValues) => {
    if (initialState.submitBlocked) return;
    if (isAmountLocked) {
      notifyError({
        title: "Cotización aceptada",
        message: "No se pueden modificar los montos de una cotización aceptada o ya convertida a reserva.",
      });
      return;
    }
    const unchangedHistoricalFiscal = unchangedHistoricalQuoteFiscal(id, existingQuote, values, prefillValues);
    if (!unchangedHistoricalFiscal && hasLegacyVat({ tax_rate: values.taxRate, line_items: lineItems })) {
      notifyValidation({ message: LEGACY_VAT_MESSAGE });
      return;
    }
    if (chargeIdentityError) {
      notifyValidation({ message: chargeIdentityError });
      return;
    }
    try { preserveQuoteChargeIdentities(lineItems, existingQuote?.line_items); }
    catch (error) {
      notifyValidation({ message: error instanceof Error ? error.message : "Revisa los cargos de la cotización." });
      return;
    }
    const generatedPayload = buildQuotePayload({
      existingQuote,
      customerId: values.customerId,
      customerName: values.customerName,
      quoteType: values.quoteType,
      rentalLines: values.rentalLines,
      saleLines: values.saleLines,
      startDate: values.dateRange?.from,
      endDate: values.dateRange?.to,
      lineItems,
      subtotal, taxRate: values.taxRate, taxAmount, total,
      validUntil: values.validUntil ?? null,
      notes: values.notes,
      currency: values.currency,
      tipoCambio: values.tipoCambio,
    });

    const payload = preserveHistoricalQuoteFiscal(generatedPayload, existingQuote, unchangedHistoricalFiscal);
    if (id) {
      // A5-05: se envía la `version` leída al abrir el formulario para que el
      // UPDATE no pise los cambios de otro usuario (bloqueo optimista).
      const expected = quoteVersion;
      updateQuote.mutate({ id, version: typeof expected === "number" ? expected : undefined, ...payload }, {


        onSuccess: () => {
          notifySuccess("Cotización actualizada");
          form.reset(values); // limpia isDirty para el guard
          navigate(`/quotes/${id}`);
        },
      });
    } else {
      createQuote.mutate(payload, {
        onSuccess: () => {
          notifySuccess("Cotización creada");
          form.reset(values);
          navigate("/quotes");
        },
      });
    }
  };

  // R14-FE-01 (Fix B): antes el submit rechazado por validación fallaba en
  // silencio (sólo error de campo, a veces fuera de viewport).
  const handleSubmit = form.handleSubmit(onValid, () => {
    notifyValidation({ title: "Revisa los campos marcados", message: "Hay datos incompletos en el formulario" });
  });


  return {
    id,
    ...initialState,
    quoteNumber: existingQuote?.quote_number ?? null,
    form,
    quoteType,
    isAmountLocked,
    chargeIdentityError,
    currency,
    taxRate,
    dateRange,
    includeLogistics: Boolean(includeLogistics),
    logisticsCost: logisticsCost ?? 0,
    includeInsurance: Boolean(includeInsurance),
    insuranceCost: insuranceCost ?? 0,
    customers, customerListQuery,
    equipmentModels,
    equipmentModelsLoading,
    lineItems,
    subtotal, taxAmount, total,
    startDate, endDate,
    isPending,
    handleSubmit,
    handleTypeChange,
    navigate,
  };
}
