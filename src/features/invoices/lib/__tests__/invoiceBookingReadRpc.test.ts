import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: rpcMock },
}));

import {
  readInvoiceBookingBillingEvidence,
  readInvoiceBookingCandidatePage,
} from "../invoiceBookingReadRpc";

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "bk-1",
    organization_id: "org-1",
    status: "confirmed",
    start_date: "2026-12-01",
    end_date: "2026-12-10",
    forklift_id: "fk-1",
    customer_id: "cust-1",
    customer_name: "Cliente Demo",
    booking_number: "RES-001",
    quote_id: null,
    quote_rental_line_index: null,
    recurring_billing: false,
    daily_rate: 100,
    weekly_rate: 600,
    monthly_rate: 2000,
    currency: "MXN",
    tipo_cambio: 1,
    forklifts: { name: "Montacargas 1", model: "FG25" },
    ...overrides,
  };
}

describe("invoiceBookingReadRpc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("readInvoiceBookingCandidatePage", () => {
    const baseArgs = {
      p_expected_organization_id: "org-1",
      p_search: "",
      p_customer_id: null,
      p_page: 0,
      p_page_size: 20,
      p_linked_ids: ["bk-linked"],
      p_include_e2e: false,
    };

    it("rejects immediately when signal is already aborted", async () => {
      const controller = new AbortController();
      controller.abort(new Error("aborted"));

      await expect(readInvoiceBookingCandidatePage(baseArgs, controller.signal)).rejects.toThrow("aborted");
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("normalizes null customer_id, deduplicates rows + linked, and passes valid payload", async () => {
      const row = makeRow({ id: "bk-1" });
      const linked = makeRow({ id: "bk-linked", status: "completed" });
      const abortSignal = vi.fn().mockResolvedValue({
        data: { rows: [row, linked], linked: [linked], hasMore: true, pageIndex: 0 },
        error: null,
      });
      rpcMock.mockReturnValue({ abortSignal });

      const controller = new AbortController();
      const result = await readInvoiceBookingCandidatePage(baseArgs, controller.signal);

      expect(rpcMock).toHaveBeenCalledWith("get_invoice_booking_candidate_page", {
        ...baseArgs,
        p_customer_id: undefined,
      });
      expect(abortSignal).toHaveBeenCalledWith(controller.signal);
      expect(result.bookings.map((b) => b.id)).toEqual(["bk-1", "bk-linked"]);
      expect(result.hasMore).toBe(true);
      expect(result.pageIndex).toBe(0);
    });

    it("throws on pageIndex, status, organization, or linked_ids mismatch", async () => {
      const scenarios = [
        { rows: [], linked: [makeRow({ id: "bk-linked" })], hasMore: false, pageIndex: 1 },
        { rows: [makeRow({ status: "cancelled" })], linked: [makeRow({ id: "bk-linked" })], hasMore: false, pageIndex: 0 },
        { rows: [makeRow({ organization_id: "org-2" })], linked: [makeRow({ id: "bk-linked" })], hasMore: false, pageIndex: 0 },
        { rows: [makeRow()], linked: [], hasMore: false, pageIndex: 0 },
      ];

      for (const data of scenarios) {
        rpcMock.mockReturnValueOnce({
          abortSignal: vi.fn().mockResolvedValue({ data, error: null }),
        });
        await expect(
          readInvoiceBookingCandidatePage(baseArgs, new AbortController().signal),
        ).rejects.toThrow("No se pudo verificar la página de reservas y sus vínculos.");
      }
    });
  });

  describe("readInvoiceBookingBillingEvidence", () => {
    const baseArgs = {
      p_expected_organization_id: "org-1",
      p_booking_ids: ["bk-1"],
      p_include_e2e: false,
    };

    it("merges invoice fields into claims and returns extensions and returns", async () => {
      rpcMock.mockReturnValue({
        abortSignal: vi.fn().mockResolvedValue({
          data: {
            bookingIds: ["bk-1"],
            invoices: [
              {
                id: "inv-1",
                status: "issued",
                line_items: [],
                moneda: "MXN",
                occupies_booking_period: true,
                billing_period_start: "2026-12-01",
                billing_period_end: "2026-12-10",
              },
            ],
            claims: [{ invoice_id: "inv-1", booking_id: "bk-1" }],
            extensions: [
              {
                booking_id: "bk-1",
                original_end_date: "2026-12-10",
                new_end_date: "2026-12-20",
                invoice_id: null,
                pending_invoice_id: null,
              },
            ],
            returns: [{ booking_id: "bk-1", forklift_id: "fk-1", inspected_at: "2026-12-10T10:00:00Z" }],
          },
          error: null,
        }),
      });

      const res = await readInvoiceBookingBillingEvidence(baseArgs, new AbortController().signal);
      expect(res.claims).toEqual([
        {
          invoice_id: "inv-1",
          booking_id: "bk-1",
          status: "issued",
          line_items: [],
          moneda: "MXN",
          occupies_booking_period: true,
          billing_period_start: "2026-12-01",
          billing_period_end: "2026-12-10",
        },
      ]);
      expect(res.extensions).toHaveLength(1);
      expect(res.returns).toHaveLength(1);
    });

    it("throws on missing bookingIds coverage, duplicate invoices, or orphan claims", async () => {
      const invalidPayloads = [
        { bookingIds: [], invoices: [], claims: [], extensions: [], returns: [] },
        {
          bookingIds: ["bk-1"],
          invoices: [
            { id: "inv-1", status: "issued", line_items: [], moneda: "MXN", occupies_booking_period: true, billing_period_start: null, billing_period_end: null },
            { id: "inv-1", status: "issued", line_items: [], moneda: "MXN", occupies_booking_period: true, billing_period_start: null, billing_period_end: null },
          ],
          claims: [{ invoice_id: "inv-1", booking_id: "bk-1" }],
          extensions: [],
          returns: [],
        },
        {
          bookingIds: ["bk-1"],
          invoices: [
            { id: "inv-1", status: "issued", line_items: [], moneda: "MXN", occupies_booking_period: true, billing_period_start: null, billing_period_end: null },
          ],
          claims: [{ invoice_id: "inv-missing", booking_id: "bk-1" }],
          extensions: [],
          returns: [],
        },
      ];

      for (const data of invalidPayloads) {
        rpcMock.mockReturnValueOnce({
          abortSignal: vi.fn().mockResolvedValue({ data, error: null }),
        });
        await expect(
          readInvoiceBookingBillingEvidence(baseArgs, new AbortController().signal),
        ).rejects.toThrow("No se pudo verificar el historial completo de las reservas.");
      }
    });
  });
});
