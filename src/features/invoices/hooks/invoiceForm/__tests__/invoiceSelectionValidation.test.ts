import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InvoiceFormValues } from "../../../lib/invoiceFormSchema";
import { buildFromInvoice } from "../invoiceFormBuilders";
import {
  applyLegacyVatSnapshotIfUnchanged,
  buildSaleAssignmentGuard,
  collectBookingQuoteIds,
  invoiceSchemaForEdit,
  toQuoteLineItems,
  validateInvoiceSelection,
  type InvoiceSelectionValidationContext,
} from "../invoiceSelectionValidation";

function makeContext(
  overrides: Partial<InvoiceSelectionValidationContext> = {},
): InvoiceSelectionValidationContext {
  return {
    isEdit: false,
    extensionId: null,
    extension: null,
    candidatesBlock: null,
    chargeBlock: null,
    relatedQuoteIds: [],
    chargeAvailabilityData: undefined,
    periods: {
      billingBookings: [],
      claims: [],
      linkedBlock: () => null,
    },
    bookingSourceQuotes: undefined,
    ...overrides,
  };
}

function makeValues(overrides: Partial<InvoiceFormValues> = {}): InvoiceFormValues {
  return {
    ...buildFromInvoice({ customer_id: "c-1" }, undefined),
    bookingIds: ["bk-1"],
    billingPeriodStart: "2026-05-01",
    billingPeriodEnd: "2026-05-31",
    ...overrides,
  };
}

describe("invoiceSelectionValidation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-15T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("collectBookingQuoteIds deduplicates truthy quote ids", () => {
    expect(collectBookingQuoteIds(undefined)).toEqual([]);
    expect(
      collectBookingQuoteIds([
        { quote_id: "q-1" },
        { quote_id: null },
        { quote_id: "q-1" },
        { quote_id: "q-2" },
      ]),
    ).toEqual(["q-1", "q-2"]);
  });

  it("buildSaleAssignmentGuard blocks only incomplete new sale invoices from a quote", () => {
    const status = { isComplete: false, totalAssigned: 1, totalRequired: 2, missingByLine: [] };
    expect(buildSaleAssignmentGuard(status, { isEdit: false, fromQuoteId: "q-1", quoteType: "sale" }).shouldBlock).toBe(true);
    expect(buildSaleAssignmentGuard(status, { isEdit: true, fromQuoteId: "q-1", quoteType: "sale" }).shouldBlock).toBe(false);
    expect(buildSaleAssignmentGuard(status, { isEdit: false, fromQuoteId: null, quoteType: "sale" }).shouldBlock).toBe(false);
    expect(buildSaleAssignmentGuard(status, { isEdit: false, fromQuoteId: "q-1", quoteType: "rental" }).shouldBlock).toBe(false);
    expect(buildSaleAssignmentGuard({ ...status, isComplete: true }, { isEdit: false, fromQuoteId: "q-1", quoteType: "sale" }).shouldBlock).toBe(false);
  });

  it("toQuoteLineItems and invoiceSchemaForEdit handle missing or edit inputs", () => {
    expect(toQuoteLineItems(null)).toEqual([]);
    expect(toQuoteLineItems({ line_items: "invalid" })).toEqual([]);
    expect(toQuoteLineItems({ line_items: [{ description: "Flete" }] })).toHaveLength(1);

    expect(invoiceSchemaForEdit(false, undefined)).toBeDefined();
    expect(
      invoiceSchemaForEdit(true, {
        id: "inv-1",
        invoice_number: "FAC-1",
        customer_id: "c-1",
        customer_name: "Cliente",
        status: "draft",
        issue_date: "2026-05-01",
        line_items: [],
        tax_rate: 16,
      } as never),
    ).toBeDefined();
  });

  it("applyLegacyVatSnapshotIfUnchanged preserves historical snapshot only for edit with legacy VAT", () => {
    const existing = {
      id: "inv-1",
      invoice_number: "FAC-1",
      customer_id: "c-1",
      customer_name: "Cliente",
      status: "draft",
      issue_date: "2026-05-01",
      line_items: [{ description: "Renta histórica", quantity: 1, unit_price: 1000, total: 1000 }],
      tax_rate: 11,
      subtotal: 1000,
      tax_amount: 110,
      total: 1110,
    };
    const payload = { subtotal: 999, tax_amount: 159.84, total: 1158.84, tax_rate: 16, line_items: [] };

    const unchanged = applyLegacyVatSnapshotIfUnchanged(
      payload,
      makeValues({ taxRate: 11, lineItems: [] }),
      true,
      existing as never,
    );
    expect(unchanged.tax_rate).toBe(11);
    expect(unchanged.total).toBe(1110);

    const changed = applyLegacyVatSnapshotIfUnchanged(
      payload,
      makeValues({ taxRate: 16, lineItems: [] }),
      true,
      existing as never,
    );
    expect(changed).toEqual(payload);
  });

  it("validateInvoiceSelection enforces candidatesBlock -> chargeBlock -> empty/selected rules in order", () => {
    expect(
      validateInvoiceSelection(
        makeValues({ bookingIds: ["bk-1"] }),
        makeContext({ candidatesBlock: "No se pudieron cargar reservas", chargeBlock: "Error de cargos" }),
      ),
    ).toEqual({ field: "bookingIds", message: "No se pudieron cargar reservas" });

    expect(
      validateInvoiceSelection(
        makeValues({ bookingIds: ["bk-1"] }),
        makeContext({ chargeBlock: "Error de cargos" }),
      ),
    ).toEqual({ field: "lineItems", message: "Error de cargos" });

    expect(
      validateInvoiceSelection(makeValues({ bookingIds: [] }), makeContext()),
    ).toBeNull();
  });

  it("validateInvoiceSelection blocks incompatible booking selection and out-of-range periods", () => {
    const bookings = [
      {
        id: "bk-1",
        customer_id: "c-1",
        start_date: "2026-05-01",
        end_date: "2026-05-31",
        currency: "MXN",
        tipo_cambio: 1,
        recurring_billing: false,
      },
      {
        id: "bk-2",
        customer_id: "c-2",
        start_date: "2026-05-01",
        end_date: "2026-05-31",
        currency: "MXN",
        tipo_cambio: 1,
        recurring_billing: false,
      },
    ];

    const mismatch = validateInvoiceSelection(
      makeValues({ bookingIds: ["bk-1", "bk-2"] }),
      makeContext({
        periods: { billingBookings: bookings as never, claims: [], linkedBlock: () => null },
      }),
    );
    expect(mismatch?.field).toBe("bookingIds");

    const outside = validateInvoiceSelection(
      makeValues({ bookingIds: ["bk-1"], billingPeriodStart: "2026-04-01", billingPeriodEnd: "2026-05-31" }),
      makeContext({
        periods: { billingBookings: bookings as never, claims: [], linkedBlock: () => null },
      }),
    );
    expect(outside?.field).toBe("billingPeriodStart");
  });
});
