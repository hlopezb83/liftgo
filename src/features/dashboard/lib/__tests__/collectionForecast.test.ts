import { describe, expect, it } from "vitest";
import { computeCollectionForecast, type ForecastInvoiceLike } from "../collectionForecast";

function makeInvoice(overrides: Partial<ForecastInvoiceLike> = {}): ForecastInvoiceLike {
  return {
    total: 100,
    balance: 100,
    moneda: "MXN",
    tipo_cambio: 1,
    due_date: "2026-09-10",
    ...overrides,
  };
}

describe("computeCollectionForecast", () => {
  it("sums overdue and upcoming 7/30 day windows with sumMoney precision", () => {
    const today = new Date(2026, 8, 10, 15, 30);
    const overdue = [
      makeInvoice({ balance: 0.1, total: 0.1, due_date: "2026-09-01" }),
      makeInvoice({ balance: 0.2, total: 0.2, due_date: "2026-09-05" }),
    ];
    const upcoming = [
      // FIX-FE-07: due today at 00:00 should be included even when `today` has afternoon time
      makeInvoice({ balance: 10.1, total: 10.1, due_date: "2026-09-10" }),
      makeInvoice({ balance: 20.2, total: 20.2, due_date: "2026-09-17" }),
      makeInvoice({ balance: 100, total: 100, due_date: "2026-09-25" }),
      makeInvoice({ balance: 999, total: 999, due_date: "2026-10-15" }),
      makeInvoice({ balance: 500, total: 500, due_date: null }),
    ];

    const result = computeCollectionForecast(overdue, upcoming, today);
    expect(result).toEqual({
      overdueTotal: 0.3,
      expected7: 30.6,
      expected30: 130.6,
      overdueCount: 2,
      fxMissingCount: 0,
      upcoming7Count: 2,
    });
  });

  it("excludes missing-FX foreign invoices from totals and reports fxMissingCount", () => {
    const today = new Date(2026, 8, 10, 9, 0);
    const overdue = [
      makeInvoice({ balance: 100, total: 100, moneda: "USD", tipo_cambio: null }),
    ];
    const upcoming = [
      makeInvoice({ balance: 50, total: 50, moneda: "USD", tipo_cambio: 18, due_date: "2026-09-12" }),
      makeInvoice({ balance: 200, total: 200, moneda: "USD", fx_missing: true, due_date: "2026-09-13" }),
    ];

    const result = computeCollectionForecast(overdue, upcoming, today);
    expect(result).toEqual({
      overdueTotal: 0,
      expected7: 900,
      expected30: 900,
      overdueCount: 1,
      fxMissingCount: 2,
      upcoming7Count: 2,
    });
  });
});
