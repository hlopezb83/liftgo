import { useEffect, useEffectEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useSuppliers } from "@/features/suppliers";
import { useEffectiveExchangeRate } from "@/hooks/useEffectiveExchangeRate";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { toYMD } from "@/lib/date/toYMD";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { BANXICO_DOF_SERIES_ID } from "@/lib/fx/exchangeRateRpc";
import { nonNegativeAmountCoerced, positiveAmountCoerced } from "@/lib/schemas";
import { nowMty } from "@/lib/utils";
import { supplierBillFormTotal } from "../lib/supplierBillFormTotal";
import { useCreateSupplierBill, useUpdateSupplierBill } from "./useSupplierBillMutations";
import type { SupplierBillDetail } from "./useSupplierBill";
import type { ExpenseCategory } from "../lib/supplierBillConstants";

export const supplierBillFormSchema = z.object({
  supplier_id: z.string().min(1, "Selecciona un proveedor"),
  category: z.string().min(1, "Selecciona una categoría"),
  description: z.string().default(""),
  issue_date: z.date({ error: "Fecha de emisión requerida" }),
  due_date: z.date().optional(),
  coverage_start: z.date().optional(),
  coverage_end: z.date().optional(),
  currency: z.enum(["MXN", "USD"]),
  exchange_rate: positiveAmountCoerced("Tipo de cambio inválido").default(1),
  subtotal: nonNegativeAmountCoerced("Subtotal inválido"),
  // Descuento a nivel Comprobante (atributo `Descuento` del CFDI).
  discount: nonNegativeAmountCoerced("Descuento inválido").default(0),
  tax_amount: nonNegativeAmountCoerced("Impuesto inválido").default(0),
  retention_iva: nonNegativeAmountCoerced("Retención IVA inválida").default(0),
  retention_isr: nonNegativeAmountCoerced("Retención ISR inválida").default(0),
  cfdi_uuid: z.string().default(""),
  payment_method_sat: z.enum(["PUE", "PPD"]).optional(),
}).superRefine((v, ctx) => {
  const hasStart = !!v.coverage_start;
  const hasEnd = !!v.coverage_end;
  if (hasStart !== hasEnd) {
    ctx.addIssue({ code: "custom", path: [hasStart ? "coverage_end" : "coverage_start"], message: "Ambas fechas de cobertura son requeridas" });
  }
  if (v.coverage_start && v.coverage_end && v.coverage_end.getTime() < v.coverage_start.getTime()) {
    ctx.addIssue({ code: "custom", path: ["coverage_end"], message: "Fin de cobertura debe ser posterior al inicio" });
  }
  // F6 (Sprint M1): el descuento no puede exceder el subtotal — de lo
  // contrario el total (subtotal − descuento + impuestos − retenciones)
  // saldría negativo.
  // R7-08: TC = 1 es el default del formulario; en moneda foránea significa
  // "sin capturar" y contaminaría los totales en MXN (KPIs, aging, P&L).
  if (v.currency !== "MXN" && v.exchange_rate === 1) {
    ctx.addIssue({
      code: "custom",
      path: ["exchange_rate"],
      message: "Captura el tipo de cambio real de la factura (no puede ser 1 en moneda extranjera)",
    });
  }
  if (v.discount > v.subtotal) {
    ctx.addIssue({
      code: "custom",
      path: ["discount"],
      message: "El descuento no puede ser mayor que el subtotal",
    });
  }
  // M-21b: las retenciones no pueden exceder la base gravable real
  // (subtotal − descuento + impuestos). Usar `subtotal + tax` dejaría pasar
  // retenciones que, al restarse del descuento, producen un total negativo.
  if (v.retention_iva + v.retention_isr > v.subtotal - v.discount + v.tax_amount) {
    ctx.addIssue({
      code: "custom",
      path: ["retention_iva"],
      message: "Las retenciones (IVA + ISR) no pueden exceder la base gravable (subtotal − descuento + impuestos)",
    });
  }
});

export type SupplierBillFormInput = z.input<typeof supplierBillFormSchema>;
export type SupplierBillFormData = z.infer<typeof supplierBillFormSchema>;

function parseYMD(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

function billToFormDefaults(bill: SupplierBillDetail): SupplierBillFormData {
  return {
    supplier_id: bill.supplier_id ?? "",
    category: bill.category ?? "",
    description: bill.description ?? "",
    issue_date: parseYMD(bill.issue_date) ?? nowMty(),
    due_date: parseYMD(bill.due_date),
    coverage_start: parseYMD(bill.coverage_start),
    coverage_end: parseYMD(bill.coverage_end),
    currency: (bill.currency === "USD" ? "USD" : "MXN"),
    exchange_rate: Number(bill.exchange_rate ?? 1),
    subtotal: Number(bill.subtotal),
    discount: Number(bill.discount ?? 0),
    tax_amount: Number(bill.tax_amount),
    retention_iva: Number(bill.retention_iva),
    retention_isr: Number(bill.retention_isr),
    cfdi_uuid: bill.cfdi_uuid ?? "",
    payment_method_sat:
      bill.payment_method_sat === "PUE" || bill.payment_method_sat === "PPD"
        ? bill.payment_method_sat
        : undefined,
  };
}

function computeSuggestedDueDate(
  days: number | null | undefined,
  issueDate: Date | undefined,
): Date | null {
  if (!days || !issueDate) return null;
  const d = new Date(issueDate);
  d.setDate(d.getDate() + days);
  return d;
}

function buildSupplierBillSubmitPayload(
  data: SupplierBillFormData,
  initialBill: SupplierBillDetail | null | undefined,
  overrides: SupplierBillFormOverrides | undefined,
) {
  const basePayload = {
    supplier_id: data.supplier_id,
    category: data.category as ExpenseCategory,
    description: data.description || null,
    issue_date: toYMD(data.issue_date) ?? "",
    due_date: toYMD(data.due_date) ?? null,
    coverage_start: toYMD(data.coverage_start) ?? null,
    coverage_end: toYMD(data.coverage_end) ?? null,
    currency: data.currency,
    exchange_rate: data.currency === "MXN" ? 1 : data.exchange_rate,
    subtotal: data.subtotal,
    discount: data.discount,
    tax_amount: data.tax_amount,
    retention_iva: data.retention_iva,
    retention_isr: data.retention_isr,
    total: supplierBillFormTotal(data, initialBill),
    cfdi_uuid: data.cfdi_uuid || null,
    payment_method_sat: data.payment_method_sat ?? null,
  };
  return overrides?.cfdiXmlUrl !== undefined
    ? { ...basePayload, cfdi_xml_url: overrides.cfdiXmlUrl }
    : basePayload;
}

function isSavedCustomRate(exchangeRate: unknown): boolean {
  const rate = Number(exchangeRate);
  return Number.isFinite(rate) && rate > 0 && rate !== 1;
}

function buildEmptyBillDefaults(): SupplierBillFormData {
  return {
    supplier_id: "",
    category: "",
    description: "",
    issue_date: nowMty(),
    currency: "MXN",
    exchange_rate: 1,
    subtotal: 0,
    discount: 0,
    tax_amount: 0,
    retention_iva: 0,
    retention_isr: 0,
    cfdi_uuid: "",
  };
}

function computeSupplierBillTotals(
  values: {
    subtotalRaw: unknown;
    discountRaw: unknown;
    taxRaw: unknown;
    retIvaRaw: unknown;
    retIsrRaw: unknown;
    currency: string;
    exchangeRate: unknown;
  },
  initialBill: SupplierBillDetail | null | undefined,
): number {
  const exchangeRate =
    typeof values.exchangeRate === "number" || typeof values.exchangeRate === "string"
      ? values.exchangeRate
      : undefined;
  return supplierBillFormTotal(
    {
      subtotal: Number(values.subtotalRaw || 0),
      discount: Number(values.discountRaw || 0),
      tax_amount: Number(values.taxRaw || 0),
      retention_iva: Number(values.retIvaRaw || 0),
      retention_isr: Number(values.retIsrRaw || 0),
      currency: values.currency,
      exchange_rate: exchangeRate,
    },
    initialBill,
  );
}

export interface SupplierBillFormOverrides {
  initialValues?: Partial<SupplierBillFormData>;
  cfdiXmlUrl?: string | null;
}

export function useSupplierBillForm(
  open: boolean,
  onClose: () => void,
  initialBill?: SupplierBillDetail | null,
  overrides?: SupplierBillFormOverrides,
) {
  const create = useCreateSupplierBill();
  const update = useUpdateSupplierBill();
  const isEdit = !!initialBill;

  const buildDefaults = (): SupplierBillFormData => {
    if (initialBill) return billToFormDefaults(initialBill);
    return { ...buildEmptyBillDefaults(), ...(overrides?.initialValues ?? {}) };
  };

  const form = useForm<SupplierBillFormInput, unknown, SupplierBillFormData>({
    resolver: typedZodResolver(supplierBillFormSchema),
    defaultValues: buildDefaults(),
  });

  const resetForOpen = useEffectEvent(() => {
    form.reset(buildDefaults());
  });
  useEffect(() => {
    if (!open) return;
    resetForOpen();
  }, [open, initialBill?.id]);


  const { data: suppliersList } = useSuppliers();
  const [supplierId, issueDate, dueDate, subtotalRaw, discountRaw, taxRaw, retIvaRaw, retIsrRaw, currency, exchangeRate] = useWatch({
    control: form.control,
    name: ["supplier_id", "issue_date", "due_date", "subtotal", "discount", "tax_amount", "retention_iva", "retention_isr", "currency", "exchange_rate"],
  });

  const selectedSupplier = suppliersList?.find((s) => s.id === supplierId);
  const suggestedDueDate = computeSuggestedDueDate(selectedSupplier?.default_payment_terms_days, issueDate);

  const applySuggestedDueDate = useEffectEvent(() => {
    if (suggestedDueDate && !dueDate && !isEdit) {
      form.setValue("due_date", suggestedDueDate);
    }
  });
  useEffect(() => {
    applySuggestedDueDate();
  }, [supplierId, issueDate]);

  const hasSavedValidRate = isSavedCustomRate(exchangeRate);
  const banxicoFx = useEffectiveExchangeRate({
    currency,
    date: issueDate,
    seriesId: BANXICO_DOF_SERIES_ID,
    enabled: open && currency === "USD" && !hasSavedValidRate,
  });

  useEffect(() => {
    if (!open || currency !== "USD" || banxicoFx.rate === null) return;
    if (form.getFieldState("exchange_rate").isDirty) return;
    if (hasSavedValidRate) return;
    form.setValue("exchange_rate", banxicoFx.rate, { shouldDirty: false, shouldValidate: true });
  }, [open, currency, hasSavedValidRate, banxicoFx.rate, form]);

  const total = computeSupplierBillTotals(
    { subtotalRaw, discountRaw, taxRaw, retIvaRaw, retIsrRaw, currency, exchangeRate },
    initialBill,
  );

  const onSubmit = (data: SupplierBillFormData) => {
    const payload = buildSupplierBillSubmitPayload(data, initialBill, overrides);

    if (isEdit && initialBill) {
      update.mutate(
        { id: initialBill.id, patch: payload },
        { onSuccess: onClose },
      );
    } else {
      create.mutate(payload, { onSuccess: onClose });
    }
  };

  const isPending = create.isPending || update.isPending;
  // UX-M2: bloquea navegación / recarga si hay cambios sin guardar y no está enviando.
  useUnsavedChangesGuard(open && form.formState.isDirty && !isPending);

  return {
    form, selectedSupplier, suggestedDueDate, total,
    isEdit,
    isPending,
    onSubmit: form.handleSubmit(onSubmit),
  };
}
