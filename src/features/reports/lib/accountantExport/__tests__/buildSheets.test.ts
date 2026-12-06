import { describe, expect, it } from "vitest";
import { buildAccountantSheets } from "../buildSheets";
import type { ExportData, ExportOptions, Invoice, Sections } from "../model";

const ORG_ID = "10000000-0000-4000-8000-000000000001";
const COMPANY = { razon_social: "LiftGo SA", rfc: "XAXX010101000" };
const ALL_PERMS: Sections = { sales: true, purchases: true, expenses: true };

const makeInvoice = (overrides: Partial<Invoice>): Invoice => ({
  id: "inv-1",
  organization_id: ORG_ID,
  invoice_number: "FAC-1",
  issued_at: "2026-07-10",
  due_date: "2026-07-20",
  customer_name: "Cliente A",
  receptor_razon_social: "Cliente A SA",
  receptor_rfc: "XEXX010101000",
  cfdi_uuid: "uuid-1",
  serie: "A",
  folio: "1",
  moneda: "MXN",
  tipo_cambio: 1,
  subtotal: 100,
  tax_amount: 16,
  tax_rate: 16,
  total: 116,
  status: "sent",
  cfdi_status: "stamped",
  cancellation_status: "none",
  cancelled_at: null,
  substitution_uuid: null,
  facturapi_env: "live",
  is_e2e: false,
  metodo_pago: "PUE",
  forma_pago: "03",
  uso_cfdi: "G03",
  billing_period_start: null,
  billing_period_end: null,
  updated_at: "2026-07-10T00:00:00Z",
  ...overrides,
});

const emptyData = (): ExportData => ({
  invoices: [],
  credits: [],
  payments: [],
  bills: [],
  supplierPayments: [],
  expenses: [],
  invoiceReferences: [],
  billReferences: [],
  startedAt: "2026-07-01T00:00:00Z",
  finishedAt: "2026-07-01T00:01:00Z",
});

const baseOptions = (overrides?: Partial<ExportOptions>): ExportOptions => ({
  organizationId: ORG_ID,
  start: "2026-07-01",
  end: "2026-07-31",
  sections: { sales: true, purchases: true, expenses: true },
  includeDrafts: false,
  includeTest: false,
  ...overrides,
});

describe("accountantExport/buildAccountantSheets", () => {
  it("filters drafts/tests, tracks out-of-period references, warns on XXX currency, and groups currency totals", () => {
    const outOfPeriodParent = makeInvoice({ id: "inv-old", invoice_number: "FAC-OLD", issued_at: "2026-06-15" });
    const data: ExportData = {
      ...emptyData(),
      invoices: [
        makeInvoice({ id: "inv-live", invoice_number: "FAC-1", total: 116, moneda: "MXN" }),
        makeInvoice({ id: "inv-draft", invoice_number: "FAC-DRAFT", status: "draft", total: 50 }),
        makeInvoice({ id: "inv-test", invoice_number: "FAC-TEST", facturapi_env: "test", total: 60 }),
        makeInvoice({ id: "inv-xxx", invoice_number: "FAC-XXX", moneda: "XXX", total: 70 }),
      ],
      invoiceReferences: [outOfPeriodParent],
      payments: [
        {
          id: "pay-1",
          organization_id: ORG_ID,
          invoice_id: "inv-old",
          payment_date: "2026-07-15",
          amount: 116,
          currency: "MXN",
          exchange_rate: 1,
          amount_mxn: 116,
          payment_method: "transfer",
          payment_form_sat: "03",
          reference_number: "REF-1",
          installment_number: 1,
          prior_balance: 116,
          is_e2e: false,
          rep_number: "REP-1",
          rep_folio: "1",
          rep_cfdi_uuid: "rep-uuid-1",
          rep_cfdi_status: "stamped",
          rep_cancellation_status: "none",
          rep_cancelled_at: null,
          rep_substitution_uuid: null,
        },
      ],
      expenses: [
        {
          id: "exp-1",
          organization_id: ORG_ID,
          expense_date: "2026-07-05",
          amount: 200,
          category: "renta",
          description: "Renta bodega",
          supplier_id: null,
          supplier_bill_id: null,
          cfdi_uuid: null,
          updated_at: "2026-07-05T00:00:00Z",
        },
      ],
    };

    const sheets = buildAccountantSheets(baseOptions(), data, COMPANY, ALL_PERMS);
    const byName = Object.fromEntries(sheets.map((s) => [s.name, s]));

    expect(byName.Ventas.rows).toHaveLength(2);
    expect(byName.Ventas.rows.find((r) => r.Folio === "FAC-XXX")?.["Advertencia moneda"]).toContain("Moneda no verificable");
    expect(byName.Referencias.rows).toHaveLength(1);
    expect(byName["REP asociados a cobros"].rows).toHaveLength(1);
    expect(byName["Gastos operativos"].rows).toHaveLength(1);

    const resumenSales = byName["Resumen por moneda"].rows.find((r) => r.Hoja === "Ventas");
    expect(resumenSales).toMatchObject({ Moneda: "MXN", Registros: 1, "Total original": 116 });

    const controlMap = Object.fromEntries(byName.Control.rows.map((r) => [r.Concepto, r.Valor]));
    expect(controlMap["Borradores omitidos por filtro"]).toBe(1);
    expect(controlMap["Filas prueba omitidas por filtro"]).toBe(1);
  });

  it("throws on non-finite amounts in source data", () => {
    const data = emptyData();
    data.expenses.push({
      id: "exp-bad",
      organization_id: ORG_ID,
      expense_date: "2026-07-05",
      amount: Number.NaN,
      category: "renta",
      description: "Bad",
      supplier_id: null,
      supplier_bill_id: null,
      cfdi_uuid: null,
      updated_at: "2026-07-05T00:00:00Z",
    });
    expect(() => buildAccountantSheets(baseOptions(), data, COMPANY, ALL_PERMS)).toThrow(/Importe no válido/);
  });
});
