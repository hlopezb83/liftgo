import { describe, expect, it } from "vitest";
import {
  computeAgingBucketTotals,
  computeAgingVisibleSummary,
  getAgingBucket,
  getOverdueCutoffYmd,
  normalizeOverdueInvoices,
  type OverdueInvoiceLike,
} from "../arAgingMath";

function makeInvoice(overrides: Partial<OverdueInvoiceLike> & { id?: string } = {}) {
  return {
    id: overrides.id ?? "inv-1",
    due_date: "2026-09-01",
    balance: 100,
    balance_mxn: 100,
    fx_missing: false,
    moneda: "MXN",
    tipo_cambio: 1,
    ...overrides,
  };
}

describe("arAgingMath", () => {
  it("getOverdueCutoffYmd returns yesterday relative to business date", () => {
    expect(getOverdueCutoffYmd(new Date(2026, 8, 10, 14, 30))).toBe("2026-09-09");
  });

  it("getAgingBucket classifies boundaries cleanly", () => {
    expect(getAgingBucket(1)).toBe("0-30");
    expect(getAgingBucket(30)).toBe("0-30");
    expect(getAgingBucket(31)).toBe("31-60");
    expect(getAgingBucket(60)).toBe("31-60");
    expect(getAgingBucket(61)).toBe("61-90");
    expect(getAgingBucket(90)).toBe("61-90");
    expect(getAgingBucket(91)).toBe("90+");
  });

  it("normalizeOverdueInvoices enforces >= 1 day overdue and normalizes FX", () => {
    const now = new Date(2026, 8, 10, 18, 0);
    const rows = normalizeOverdueInvoices(
      [
        makeInvoice({ id: "null-due", due_date: null }),
        makeInvoice({ id: "due-today", due_date: "2026-09-10" }),
        makeInvoice({ id: "future", due_date: "2026-09-12" }),
        makeInvoice({ id: "yesterday", due_date: "2026-09-09", balance: 50, balance_mxn: 50 }),
        makeInvoice({
          id: "usd-fallback",
          due_date: "2026-08-01",
          balance: 100,
          balance_mxn: null,
          moneda: "USD",
          tipo_cambio: 18.5,
        }),
        makeInvoice({
          id: "usd-missing-fx",
          due_date: "2026-05-01",
          balance: 200,
          balance_mxn: 200,
          fx_missing: true,
          moneda: "USD",
          tipo_cambio: null,
        }),
      ],
      now,
    );

    expect(rows.map((r) => r.id)).toEqual(["yesterday", "usd-fallback", "usd-missing-fx"]);
    expect(rows[0]).toMatchObject({ days_overdue: 1, bucket: "0-30", balance_mxn: 50 });
    expect(rows[1]).toMatchObject({ days_overdue: 40, bucket: "31-60", balance_mxn: 1850 });
    expect(rows[2]).toMatchObject({ days_overdue: 132, bucket: "90+", balance_mxn: null });
  });

  it("computeAgingBucketTotals and computeAgingVisibleSummary use sumMoney and exclude null FX", () => {
    const now = new Date(2026, 8, 10, 9, 0);
    const normalized = normalizeOverdueInvoices(
      [
        makeInvoice({ id: "a", due_date: "2026-09-05", balance_mxn: 0.1 }),
        makeInvoice({ id: "b", due_date: "2026-09-01", balance_mxn: 0.2 }),
        makeInvoice({ id: "c", due_date: "2026-07-20", balance_mxn: 300 }),
        makeInvoice({ id: "d", due_date: "2026-07-15", balance_mxn: null, fx_missing: true }),
      ],
      now,
    );

    const totals = computeAgingBucketTotals(normalized);
    expect(totals).toEqual({ "0-30": 0.3, "31-60": 300, "61-90": 0, "90+": 0 });

    const all = computeAgingVisibleSummary(normalized, null);
    expect(all.fxMissingCount).toBe(1);
    expect(all.visibleTotal).toBe(300.3);

    const bucket31 = computeAgingVisibleSummary(normalized, "31-60");
    expect(bucket31.visibleInvoices.map((i) => i.id)).toEqual(["c", "d"]);
    expect(bucket31.fxMissingCount).toBe(1);
    expect(bucket31.visibleTotal).toBe(300);
  });
});
