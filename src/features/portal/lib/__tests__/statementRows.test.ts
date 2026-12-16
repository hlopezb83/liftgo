import { describe, expect, it } from "vitest";
import { buildStatementRows } from "../statementRows";

type Inv = {
  id: string;
  total: number;
  paid_amount?: number;
  credited_amount?: number;
  balance?: number;
  moneda?: string | null;
  tipo_cambio?: number | null;
};

const pagos: { invoice_id: string | null }[] = [];

function rowsOf(invs: Inv[]) {
  return buildStatementRows(invs, pagos);
}

describe("R8-04 · estado de cuenta del portal", () => {
  it("matriz de tipo de cambio", () => {
    const invs: Inv[] = [
      { id: "mxn", total: 100, balance: 100, moneda: "MXN", tipo_cambio: null },
      { id: "usd-null", total: 100, balance: 100, moneda: "USD", tipo_cambio: null },
      { id: "usd-cero", total: 100, balance: 100, moneda: "USD", tipo_cambio: 0 },
      { id: "usd-neg", total: 100, balance: 100, moneda: "USD", tipo_cambio: -5 },
      { id: "usd-uno", total: 100, balance: 100, moneda: "USD", tipo_cambio: 1 },
      { id: "usd-ok", total: 100, balance: 100, moneda: "USD", tipo_cambio: 18 },
    ];
    const rows = rowsOf(invs);
    expect(rows.map((r) => r.fxMissing)).toEqual([false, true, true, true, true, false]);
    expect(rows[rows.length - 1].balanceMxn).toBe(1800);
    expect(rows[1].balanceMxn).toBeNull();
  });
});
