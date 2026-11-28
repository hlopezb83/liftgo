/** Date-only billing boundaries use UTC components for Monterrey calendar days. */
export function dateOnlyToMty(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIsoDate(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function fmtMx(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function firstOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function lastOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
}

// Hard catch-up limit: at most two years per booking and request.
export const MAX_CATCHUP_ITERATIONS = 24;

export function isBookingEnded(
  endDate: string | null | undefined,
  billingStart: Date,
): boolean {
  return !!endDate && dateOnlyToMty(endDate) < billingStart;
}

/** The first and final cycles retain their inclusive contract boundaries. */
export function nextBillingPeriod(
  lastBilled: string | null,
  startDate: string,
  endDate: string | null | undefined,
): { billingStart: Date; billingEnd: Date; isProrated: boolean } {
  let billingStart: Date;
  let isProrated = false;
  if (lastBilled) {
    const last = dateOnlyToMty(lastBilled);
    billingStart = new Date(
      Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1),
    );
  } else {
    billingStart = dateOnlyToMty(startDate);
    isProrated = billingStart.getUTCDate() !== 1;
  }
  let billingEnd = lastOfMonth(billingStart);
  if (endDate) {
    const contractEnd = dateOnlyToMty(endDate);
    if (contractEnd >= billingStart && contractEnd < billingEnd) {
      billingEnd = contractEnd;
      isProrated = true;
    }
  }
  return { billingStart, billingEnd, isProrated };
}

/** Inclusive anniversary month from start; day 31 clamps to short months. */
export function anniversaryCycleEnd(start: string): string {
  const date = dateOnlyToMty(start);
  const day = date.getUTCDate();
  const nextMonthLast = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0),
  ).getUTCDate();
  const anniversary = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      Math.min(day, nextMonthLast),
    ),
  );
  anniversary.setUTCDate(anniversary.getUTCDate() - 1);
  return toIsoDate(anniversary);
}

export function nextIsoDay(value: string): string {
  const date = dateOnlyToMty(value);
  date.setUTCDate(date.getUTCDate() + 1);
  return toIsoDate(date);
}

export function inclusiveDays(start: string, end: string): number {
  return Math.round(
    (dateOnlyToMty(end).getTime() - dateOnlyToMty(start).getTime()) / 86400000,
  ) + 1;
}
