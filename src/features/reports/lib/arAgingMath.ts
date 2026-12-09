import { differenceInCalendarDays, parseISO, subDays } from "date-fns";
import { toYMD } from "@/lib/format/dateFormats";
import { sumMoney, toMxn } from "@/lib/money";
import { nowMty } from "@/lib/utils";

export const AGING_STATUSES: readonly string[] = ["sent", "partial", "overdue"];

export type AgingBucket = "0-30" | "31-60" | "61-90" | "90+";

export interface OverdueInvoiceLike {
  due_date: string | null;
  balance: number;
  balance_mxn: number | null;
  fx_missing: boolean;
  moneda: string | null;
  tipo_cambio: number | null;
}

export type AgingInvoiceRow<T extends OverdueInvoiceLike> = Omit<T, "balance_mxn"> & {
  days_overdue: number;
  bucket: AgingBucket;
  balance_mxn: number | null;
};

interface AgingVisibleSummary<Row extends { bucket: AgingBucket; balance_mxn: number | null }> {
  visibleInvoices: Row[];
  fxMissingCount: number;
  visibleTotal: number;
}

/** Classifies overdue calendar days into standard AR aging buckets. */
export function getAgingBucket(days: number): AgingBucket {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

/**
 * M-13: canonical overdue definition requires `due_date < today` (>= 1 day overdue).
 * The RPC `p_due_to` filter is inclusive, so pass yesterday's date key.
 */
export function getOverdueCutoffYmd(now: Date = nowMty()): string {
  return toYMD(subDays(now, 1));
}

/**
 * Filters raw balance rows to >= 1 calendar day overdue, computes overdue days
 * and bucket, and normalizes balance to MXN (returning null when FX is missing).
 */
export function normalizeOverdueInvoices<T extends OverdueInvoiceLike>(
  rawOverdue: ReadonlyArray<T>,
  now: Date = nowMty(),
): AgingInvoiceRow<T>[] {
  const rows: AgingInvoiceRow<T>[] = [];
  for (const inv of rawOverdue) {
    if (!inv.due_date) continue;
    const days = differenceInCalendarDays(now, parseISO(inv.due_date));
    if (days < 1) continue;
    // R6-B2 / H-2: prefer server balance_mxn; fallback toMxn; null when FX is missing.
    const balanceMxn = inv.fx_missing
      ? null
      : inv.balance_mxn != null
        ? Number(inv.balance_mxn)
        : toMxn(Number(inv.balance), inv.moneda, inv.tipo_cambio);
    rows.push({
      ...inv,
      days_overdue: days,
      bucket: getAgingBucket(days),
      balance_mxn: balanceMxn,
    });
  }
  return rows;
}

/** Sums normalized MXN balances per aging bucket, excluding rows missing FX. */
export function computeAgingBucketTotals(
  overdueInvoices: ReadonlyArray<{ bucket: AgingBucket; balance_mxn: number | null }>,
): Record<AgingBucket, number> {
  const buckets: Record<AgingBucket, number[]> = { "0-30": [], "31-60": [], "61-90": [], "90+": [] };
  for (const inv of overdueInvoices) {
    if (inv.balance_mxn != null) buckets[inv.bucket].push(inv.balance_mxn);
  }
  return {
    "0-30": sumMoney(buckets["0-30"]),
    "31-60": sumMoney(buckets["31-60"]),
    "61-90": sumMoney(buckets["61-90"]),
    "90+": sumMoney(buckets["90+"]),
  };
}

/** Computes visible invoices, missing-FX count, and visible total for a selected bucket. */
export function computeAgingVisibleSummary<Row extends { bucket: AgingBucket; balance_mxn: number | null }>(
  overdueInvoices: ReadonlyArray<Row>,
  selectedBucket: string | null,
): AgingVisibleSummary<Row> {
  const visibleInvoices = selectedBucket
    ? overdueInvoices.filter((inv) => inv.bucket === selectedBucket)
    : [...overdueInvoices];
  const fxMissingCount = visibleInvoices.filter((inv) => inv.balance_mxn == null).length;
  const visibleTotal = sumMoney(visibleInvoices.map((inv) => inv.balance_mxn));
  return { visibleInvoices, fxMissingCount, visibleTotal };
}
