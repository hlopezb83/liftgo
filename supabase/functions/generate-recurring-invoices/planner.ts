import { isBookingEnded } from "./periods.ts";
import {
  futurePeriodLimit,
  type FuturePeriodOptions,
} from "./futurePeriods.ts";
import {
  type InvoicePeriods,
  mergedInvoicePeriods,
  periodCoverageFromIntervals,
} from "./invoiceHistory.ts";
import {
  pendingAnniversaryPeriods,
  pendingCanonicalPeriodsFromCoverage,
} from "./coverage.ts";
import { fiscalSnapshot, previewFingerprint } from "./planFingerprint.ts";
import {
  buildBasePreviewLine,
  buildPlanItem,
  resolveBookingMeta,
  resolveIneligibilityReason,
  resolvePeriodBounds,
} from "./planLineHelpers.ts";
import type {
  PlanItem,
  PlanningContext,
  PreviewLine,
  RecurringPlan,
} from "./planTypes.ts";

async function planBookingContext(
  context: PlanningContext,
  nowMty: Date,
  planningLimit: Date,
  futureOptions: FuturePeriodOptions,
  lines: PreviewLine[],
  items: PlanItem[],
): Promise<{ truncated: boolean; pendingCount: number }> {
  const { booking, invoices, fiscal, chargeSnapshot } = context;
  const meta = resolveBookingMeta(context);
  let coverageIntervals: InvoicePeriods | undefined;
  const getCoverage = () =>
    coverageIntervals === undefined
      ? (coverageIntervals = mergedInvoicePeriods(invoices))
      : coverageIntervals;
  const anniversary = pendingAnniversaryPeriods(
    booking.start_date,
    booking.end_date,
    planningLimit,
    getCoverage(),
  );
  const pending = anniversary
    ? {
      starts: anniversary.periods.map((p) => p.start),
      pendingCount: anniversary.pendingCount,
    }
    : pendingCanonicalPeriodsFromCoverage(
      booking.start_date,
      booking.end_date,
      planningLimit,
      getCoverage,
    );

  let emitted = 0;
  let fiscalFingerprint: string | undefined;
  for (const [candidateIndex, candidateStart] of pending.starts.entries()) {
    const bounds = resolvePeriodBounds(
      booking,
      candidateStart,
      anniversary?.periods[candidateIndex],
      meta.monthlyRate,
    );
    if (
      isBookingEnded(booking.end_date, bounds.billingStart) ||
      bounds.billingStart > planningLimit
    ) break;

    const baseLine = buildBasePreviewLine(context, meta, bounds, nowMty);
    const coverage = periodCoverageFromIntervals(
      getCoverage(),
      bounds.startStr,
      bounds.endStr,
    );
    emitted++;
    if (coverage === "covered") continue;

    const ineligibility = resolveIneligibilityReason(context, meta, coverage);
    if (ineligibility) {
      lines.push({
        ...baseLine,
        eligible: false,
        reason: ineligibility.reason,
      });
      if (ineligibility.stopBooking) break;
      continue;
    }

    baseLine.previewFingerprint = await previewFingerprint({
      bookingId: booking.id,
      organizationId: booking.organization_id,
      customerId: booking.customer_id,
      customerName: booking.customer_name,
      forklift: booking.forklifts,
      coverage: meta.coverageSnapshot,
      startStr: bounds.startStr,
      endStr: bounds.endStr,
      monthlyRate: meta.monthlyRate,
      billedAmount: bounds.billedAmount,
      currency: meta.currency,
      tipoCambio: meta.tipoCambio,
      fiscal,
      quoteId: booking.quote_id ?? null,
      quote: booking.quotes ?? null,
      charges: chargeSnapshot,
      rateWarning: baseLine.rateWarning,
    });
    lines.push(baseLine);
    if (futureOptions.includeFuturePeriods && fiscalFingerprint === undefined) {
      fiscalFingerprint = await previewFingerprint(fiscalSnapshot(fiscal));
    }
    items.push(
      buildPlanItem(
        context,
        meta,
        bounds,
        baseLine,
        fiscalFingerprint,
        futureOptions.includeFuturePeriods,
      ),
    );
  }

  const truncated = emitted === pending.starts.length &&
    pending.pendingCount > 0;
  return { truncated, pendingCount: truncated ? pending.pendingCount : 0 };
}

/** Deterministic planner: no clock, database, network, or writes. */
export async function planRecurringInvoices(
  contexts: PlanningContext[],
  nowMty: Date,
  futureOptions: FuturePeriodOptions = {},
): Promise<RecurringPlan> {
  const planningLimit = futurePeriodLimit(futureOptions, nowMty);
  const lines: PreviewLine[] = [];
  const items: PlanItem[] = [];
  let truncated = false;
  let pendingCount = 0;

  for (const context of contexts) {
    const outcome = await planBookingContext(
      context,
      nowMty,
      planningLimit,
      futureOptions,
      lines,
      items,
    );
    if (outcome.truncated) {
      truncated = true;
      pendingCount += outcome.pendingCount;
    }
  }

  return { lines, items, truncated, pendingCount };
}
