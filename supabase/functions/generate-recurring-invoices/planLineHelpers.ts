import { computeProrate } from "./prorate.ts";
import {
  dateOnlyToMty,
  fmtMx,
  inclusiveDays,
  lastOfMonth,
  nextBillingPeriod,
  toIsoDate,
} from "./periods.ts";
import { periodCoverageFromIntervals } from "./invoiceHistory.ts";
import type {
  BookingSource,
  PlanItem,
  PlanningContext,
  PreviewLine,
} from "./planTypes.ts";

export interface BookingBillingMeta {
  currency: string;
  tipoCambio: number;
  hasValidExchangeRate: boolean;
  configuredRate: number | null;
  monthlyRate: number;
  updatedAt: Date | null;
  coverageSnapshot: Array<{
    id: string;
    start: string | null;
    end: string | null;
  }>;
}

export function resolveBookingMeta(
  context: PlanningContext,
): BookingBillingMeta {
  const { booking, invoices, effectiveExchangeRate } = context;
  const currency = String(booking.currency ?? "MXN").toUpperCase();
  const rawTipoCambio = effectiveExchangeRate !== undefined
    ? effectiveExchangeRate
    : booking.tipo_cambio;
  const tipoCambio = Number(rawTipoCambio ?? 1);
  // FIX-8 (ronda 3): en divisa, TC nulo, <= 0 o 1 se considera faltante.
  const hasValidExchangeRate = currency === "MXN" ||
    (Number.isFinite(tipoCambio) && tipoCambio > 0 && tipoCambio !== 1);
  const forklift = booking.forklifts;
  // N-7c/R4-32: nullish para distinguir tarifa 0 pactada de tarifa ausente.
  const configuredRate = booking.monthly_rate != null
    ? Number(booking.monthly_rate)
    : (forklift?.monthly_rate != null ? Number(forklift.monthly_rate) : null);
  const coverageSnapshot = invoices.map((invoice) => ({
    id: invoice.id,
    start: invoice.billing_period_start,
    end: invoice.billing_period_end,
  })).sort((a, b) => a.id.localeCompare(b.id));

  return {
    currency,
    tipoCambio,
    hasValidExchangeRate,
    configuredRate,
    monthlyRate: configuredRate ?? 0,
    updatedAt: booking.updated_at
      ? new Date(booking.updated_at as string)
      : null,
    coverageSnapshot,
  };
}

export function resolvePeriodBounds(
  booking: BookingSource,
  candidateStart: string,
  anniversaryPeriod:
    | { start: string; end: string; cycleDays: number }
    | undefined,
  monthlyRate: number,
) {
  const { billingStart, billingEnd, isProrated } = anniversaryPeriod
    ? {
      billingStart: dateOnlyToMty(anniversaryPeriod.start),
      billingEnd: dateOnlyToMty(anniversaryPeriod.end),
      isProrated:
        inclusiveDays(anniversaryPeriod.start, anniversaryPeriod.end) <
          anniversaryPeriod.cycleDays,
    }
    : nextBillingPeriod(null, candidateStart, booking.end_date);

  if (
    !Number.isFinite(billingStart.getTime()) ||
    !Number.isFinite(billingEnd.getTime())
  ) {
    throw new Error("La reserva contiene fechas de facturación inválidas");
  }

  const daysInMonth = anniversaryPeriod
    ? anniversaryPeriod.cycleDays
    : lastOfMonth(billingStart).getUTCDate();
  const billedDays = anniversaryPeriod
    ? inclusiveDays(anniversaryPeriod.start, anniversaryPeriod.end)
    : billingEnd.getUTCDate() - billingStart.getUTCDate() + 1;
  const prorate = computeProrate(
    daysInMonth - billedDays + 1,
    daysInMonth,
    monthlyRate,
  );

  return {
    billingStart,
    billingEnd,
    startStr: toIsoDate(billingStart),
    endStr: toIsoDate(billingEnd),
    periodLabel: `${fmtMx(billingStart)} al ${fmtMx(billingEnd)}`,
    isProrated,
    proratedDays: prorate.proratedDays,
    billedAmount: prorate.billedAmount,
  };
}

export function resolveIneligibilityReason(
  context: PlanningContext,
  meta: BookingBillingMeta,
  coverage: Exclude<ReturnType<typeof periodCoverageFromIntervals>, "covered">,
): { reason: PreviewLine["reason"]; stopBooking: boolean } | null {
  if (coverage !== "uncovered") {
    return {
      reason: coverage,
      stopBooking: coverage === "legacy_period_review",
    };
  }
  if (!context.booking.customer_id) {
    return { reason: "no_customer", stopBooking: true };
  }
  if (context.quoteIssue) {
    return { reason: context.quoteIssue, stopBooking: true };
  }
  if (!meta.hasValidExchangeRate) {
    return { reason: "no_exchange_rate", stopBooking: true };
  }
  if (meta.configuredRate == null) {
    return { reason: "no_monthly_rate", stopBooking: true };
  }
  return null;
}

export function buildBasePreviewLine(
  context: PlanningContext,
  meta: BookingBillingMeta,
  bounds: ReturnType<typeof resolvePeriodBounds>,
  nowMty: Date,
): PreviewLine {
  const { booking, fiscal } = context;
  const rateWarning = !!meta.updatedAt && meta.updatedAt > bounds.billingEnd;
  return {
    bookingId: booking.id,
    quoteId: booking.quote_id ?? undefined,
    organizationId: (booking.organization_id as string | null) ?? null,
    bookingCode: booking.booking_number ?? null,
    customerId: booking.customer_id ?? null,
    customerName: booking.customer_name ?? null,
    forkliftName: booking.forklifts?.name ?? null,
    periodStart: bounds.startStr,
    periodEnd: bounds.endStr,
    periodLabel: bounds.periodLabel,
    monthlyRate: meta.monthlyRate,
    billedAmount: bounds.billedAmount,
    currency: meta.currency,
    rateWarning,
    taxRate: booking.customer_id
      ? (fiscal?.tax_rate as number | null | undefined) ?? null
      : null,
    isProrated: bounds.isProrated,
    proratedDays: bounds.isProrated ? bounds.proratedDays : undefined,
    eligible: true,
    isFuture: bounds.billingStart > nowMty,
  };
}

export function buildPlanItem(
  context: PlanningContext,
  meta: BookingBillingMeta,
  bounds: ReturnType<typeof resolvePeriodBounds>,
  baseLine: PreviewLine,
  fiscalFingerprint: string | undefined,
  includeFuturePeriods: boolean | undefined,
): PlanItem {
  const { booking } = context;
  return {
    ...(includeFuturePeriods ? { fiscalFingerprint } : {}),
    bookingId: booking.id,
    isFuture: baseLine.isFuture,
    organizationId: booking.organization_id as string,
    customerId: booking.customer_id as string,
    customerName: booking.customer_name ?? null,
    forkliftName: booking.forklifts?.name ?? null,
    forkliftSerial: booking.forklifts?.serial_number ?? null,
    monthlyRate: meta.monthlyRate,
    billedAmount: bounds.billedAmount,
    isProrated: bounds.isProrated,
    proratedDays: bounds.isProrated ? bounds.proratedDays : 0,
    billingStart: bounds.billingStart,
    billingEnd: bounds.billingEnd,
    startStr: bounds.startStr,
    endStr: bounds.endStr,
    currency: meta.currency,
    tipoCambio: meta.currency === "MXN" ? 1 : meta.tipoCambio,
    rateWarning: baseLine.rateWarning ?? false,
    quoteId: (booking.quote_id as string | null) ?? null,
  };
}
