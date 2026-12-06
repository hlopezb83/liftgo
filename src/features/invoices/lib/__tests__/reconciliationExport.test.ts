import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReconciliationRow } from "../../hooks/reconciliation/useReconciliationData";
import { downloadReconciliationXlsx } from "../reconciliationExport";

const xlsxState = vi.hoisted(() => ({
  aoaToSheet: vi.fn((data: unknown[][]) => ({ data })),
  bookNew: vi.fn(() => ({ SheetNames: [] as string[], Sheets: {} as Record<string, unknown> })),
  bookAppendSheet: vi.fn(),
  writeFile: vi.fn(),
}));

vi.mock("@e965/xlsx", () => ({
  utils: {
    aoa_to_sheet: xlsxState.aoaToSheet,
    book_new: xlsxState.bookNew,
    book_append_sheet: xlsxState.bookAppendSheet,
  },
  writeFile: xlsxState.writeFile,
}));

const makeRow = (overrides: Partial<ReconciliationRow>): ReconciliationRow => ({
  id: "inv-1",
  invoice_number: "FAC-001",
  issued_at: "2026-07-01",
  customer_name: "Cliente QA",
  status: "sent",
  cfdi_status: "stamped",
  cancellation_status: null,
  cfdi_uuid: "uuid-1",
  facturapi_invoice_id: "fapi-1",
  facturapi_env: "live",
  total: 1000,
  moneda: "MXN",
  tipo_cambio: 1,
  ...overrides,
});

describe("reconciliationExport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exports MXN/USD live stamped rows, excludes cancelled/sandbox/missing-FX from totals, and writes XLSX", async () => {
    const filename = await downloadReconciliationXlsx([
      makeRow({ invoice_number: "FAC-MXN", total: 1000, moneda: null, tipo_cambio: null }),
      makeRow({ invoice_number: "FAC-USD-OK", total: 100, moneda: "usd", tipo_cambio: 20 }),
      makeRow({ invoice_number: "FAC-USD-NOFX", total: 50, moneda: "USD", tipo_cambio: null }),
      makeRow({ invoice_number: "FAC-CANCEL", status: "cancelled", total: 500, moneda: "MXN" }),
      makeRow({ invoice_number: "FAC-SANDBOX", facturapi_env: "test", total: 300, moneda: "MXN" }),
    ]);

    expect(filename).toMatch(/^conciliacion-facturas-\d{8}-\d{4}\.xlsx$/);
    expect(xlsxState.bookAppendSheet).toHaveBeenCalledWith(expect.anything(), expect.anything(), "Conciliación");
    expect(xlsxState.writeFile).toHaveBeenCalledWith(expect.anything(), filename);

    const rows = xlsxState.aoaToSheet.mock.calls[0][0] as (string | number)[][];
    expect(rows[1][9]).toBe("MXN (por defecto)");
    expect(rows[1][12]).toBe("Sí");
    expect(rows[2][9]).toBe("USD");
    expect(rows[2][11]).toBe(2000);
    expect(rows[3][12]).toBe("No: sin tipo de cambio válido");
    expect(rows[4][12]).toBe("No: cancelada");
    expect(rows[5][12]).toBe("No: no timbrada en producción");
    expect(rows[6][10]).toBe("TOTAL TIMBRADO (MXN)");
    expect(rows[6][11]).toBe(3000);
    expect(rows[7][10]).toBe("SIN TIPO DE CAMBIO");
    expect(rows[7][12]).toContain("1 factura(s) timbrada(s)");
  });
});
