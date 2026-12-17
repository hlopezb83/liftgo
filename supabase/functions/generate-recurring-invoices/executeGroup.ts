import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { assertNoLegacyVat } from "../_shared/legacyVat.ts";
import {
  fromCents,
  resolveVatRatePercent,
  sumLineTaxCents,
  sumMoneyCents,
} from "../_shared/money.ts";
import { fmtMx } from "./periods.ts";
import { fiscalSnapshot, previewFingerprint } from "./planFingerprint.ts";
import type { PlanItem } from "./planTypes.ts";
import {
  recurringChargeAmounts,
  recurringQuoteCharges,
} from "./quoteCharges.ts";

export interface GroupExecutionRecord {
  bookingIds: string[];
  invoiceId: string;
  invoiceNumber: string | null;
}

export interface GroupRateWarning {
  bookingIds: string[];
  periodStart: string;
  periodEnd: string;
}

export interface GroupExecutionResult {
  alreadyExisted: boolean;
  record: GroupExecutionRecord;
  rateWarning: GroupRateWarning | null;
}

interface OrganizationCustomerRow {
  rfc: string | null;
  razon_social: string | null;
  regimen_fiscal: string | null;
  domicilio_fiscal_cp: string | null;
  uso_cfdi: string | null;
  tax_rate: number | null;
}

export function buildRentalLines(group: PlanItem[]) {
  return group.map((i) => {
    const proratedLabel = i.isProrated
      ? ` — prorrateado ${i.proratedDays} días`
      : "";
    const serialSuffix = i.forkliftSerial
      ? ` (Serie: ${i.forkliftSerial})`
      : "";
    return {
      description: `${i.forkliftName || "Montacargas"} — Renta mensual (${
        fmtMx(i.billingStart)
      } al ${fmtMx(i.billingEnd)}${proratedLabel})${serialSuffix}`,
      line_kind: "rental",
      clave_prod_serv: "78121604",
      clave_unidad: i.isProrated ? "E48" : "MON",
      objeto_imp: "02",
      quantity: 1,
      unit_price: i.billedAmount,
      total: i.billedAmount,
    };
  });
}

async function loadVerifiedCustomer(
  supabase: SupabaseClient,
  group: PlanItem[],
  first: PlanItem,
): Promise<OrganizationCustomerRow | null> {
  const { data: customer, error: customerError } = await supabase
    .from("organization_customers")
    .select(
      "rfc, razon_social, regimen_fiscal, domicilio_fiscal_cp, uso_cfdi, tax_rate",
    )
    .eq("customer_id", first.customerId)
    .eq("organization_id", first.organizationId)
    .maybeSingle();
  if (customerError) throw customerError;

  if (group.some((item) => item.fiscalFingerprint)) {
    const currentFingerprint = await previewFingerprint(
      fiscalSnapshot(customer),
    );
    const mismatch = group.some((item) =>
      item.fiscalFingerprint && item.fiscalFingerprint !== currentFingerprint
    );
    if (mismatch) {
      throw new Error(
        "Los datos fiscales cambiaron; actualiza la vista previa",
      );
    }
  }
  return (customer as OrganizationCustomerRow | null) ?? null;
}

function computeGroupTotals(
  group: PlanItem[],
  extraLines: ReturnType<typeof recurringQuoteCharges>,
  taxRateRaw: number | null | undefined,
) {
  const rentalLines = buildRentalLines(group);
  const lineItems = [...rentalLines, ...extraLines];
  const billedAmounts = group.map((i) => i.billedAmount);
  const rentalSubtotalCents = sumMoneyCents(billedAmounts);
  const taxRate = resolveVatRatePercent(taxRateRaw);
  assertNoLegacyVat({ tax_rate: taxRate, line_items: lineItems });

  const chargeAmounts = extraLines.map((line) =>
    recurringChargeAmounts(line, taxRate)
  );
  const subtotalCents = rentalSubtotalCents +
    chargeAmounts.reduce((sum, line) => sum + line.netCents, 0);
  const taxAmountCents = sumLineTaxCents(billedAmounts, taxRate) +
    chargeAmounts.reduce((sum, line) => sum + line.taxCents, 0);

  return { lineItems, taxRate, subtotalCents, taxAmountCents };
}

function buildCreateInvoiceRpcParams(
  bookingIds: string[],
  first: PlanItem,
  customer: OrganizationCustomerRow | null,
  lineItems: unknown[],
  taxRate: number,
  subtotalCents: number,
  taxAmountCents: number,
) {
  return {
    p_booking_ids: bookingIds,
    p_customer_id: first.customerId,
    p_customer_name: first.customerName,
    p_line_items: lineItems,
    p_subtotal: fromCents(subtotalCents),
    p_tax_rate: taxRate,
    p_tax_amount: fromCents(taxAmountCents),
    p_total: fromCents(subtotalCents + taxAmountCents),
    p_billing_period_start: first.startStr,
    p_billing_period_end: first.endStr,
    p_receptor_rfc: customer?.rfc ?? null,
    p_receptor_razon_social: customer?.razon_social || first.customerName ||
      null,
    p_receptor_regimen_fiscal: customer?.regimen_fiscal ?? null,
    p_receptor_domicilio_fiscal_cp: customer?.domicilio_fiscal_cp ?? null,
    p_uso_cfdi: customer?.uso_cfdi ?? null,
    p_moneda: first.currency,
    p_tipo_cambio: first.tipoCambio,
  };
}

export async function executePlanGroup(
  supabase: SupabaseClient,
  group: PlanItem[],
  blockedBefore: Map<string, string>,
): Promise<GroupExecutionResult> {
  const first = group[0];
  const bookingIds = group.map((i) => i.bookingId);

  const blockedFuture = group.some((item) => {
    const blocked = blockedBefore.get(item.bookingId);
    return item.isFuture && blocked !== undefined && blocked < item.startStr;
  });
  if (blockedFuture) {
    throw new Error(
      "No se anticipó el período porque uno anterior no pudo generarse",
    );
  }

  const customer = await loadVerifiedCustomer(supabase, group, first);
  const quoteIds = [
    ...new Set(group.map((i) => i.quoteId).filter((id): id is string => !!id)),
  ];
  const { data: chargeAvailability, error: chargeError } = await supabase.rpc(
    "get_quote_charge_availability",
    { p_quote_ids: quoteIds },
  );
  if (chargeError) throw chargeError;

  const extraLines = recurringQuoteCharges(chargeAvailability, quoteIds);
  const { lineItems, taxRate, subtotalCents, taxAmountCents } =
    computeGroupTotals(
      group,
      extraLines,
      customer?.tax_rate,
    );

  const rateWarning = group.some((i) => i.rateWarning)
    ? { bookingIds, periodStart: first.startStr, periodEnd: first.endStr }
    : null;

  const { data: rpcResult, error: rpcErr } = await supabase.rpc(
    "create_recurring_invoice",
    buildCreateInvoiceRpcParams(
      bookingIds,
      first,
      customer,
      lineItems,
      taxRate,
      subtotalCents,
      taxAmountCents,
    ),
  );
  if (rpcErr) throw rpcErr;

  const row = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
  if (!row?.invoice_id) throw new Error("RPC returned no invoice_id");

  return {
    alreadyExisted: row.already_existed === true,
    record: {
      bookingIds,
      invoiceId: row.invoice_id as string,
      invoiceNumber: (row.invoice_number as string) ?? null,
    },
    rateWarning,
  };
}
