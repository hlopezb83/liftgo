import { describe, expect, it } from "vitest";
import {
  INVOICE_FISCAL_LABELS,
  invoiceFiscalQueryFilter,
  invoiceFiscalStatus,
} from "../invoiceFiscalStatus";

describe("invoiceFiscalStatus", () => {
  it("prioritizes cancelled and accepted cancellation above everything else", () => {
    expect(invoiceFiscalStatus({ cfdiStatus: "cancelled", cancellationStatus: "pending" })).toBe("cancelled");
    expect(invoiceFiscalStatus({ cfdiStatus: "stamped", cancellationStatus: "accepted" })).toBe("cancelled");
    expect(INVOICE_FISCAL_LABELS.cancelled).toBe("Cancelada");
  });

  it("returns cancellation_pending when cancellationStatus is pending", () => {
    expect(invoiceFiscalStatus({ cfdiStatus: "stamped", cancellationStatus: "pending" })).toBe("cancellation_pending");
    expect(invoiceFiscalStatus({ cfdiStatus: null, cancellationStatus: "pending" })).toBe("cancellation_pending");
  });

  it("returns pending when cfdiStatus is null, undefined, or pending", () => {
    expect(invoiceFiscalStatus({})).toBe("pending");
    expect(invoiceFiscalStatus({ cfdiStatus: null, cancellationStatus: "rejected" })).toBe("pending");
    expect(invoiceFiscalStatus({ cfdiStatus: "pending" })).toBe("pending");
  });

  it("maps stamping, stamped, error, and falls back to unknown", () => {
    expect(invoiceFiscalStatus({ cfdiStatus: "stamping" })).toBe("stamping");
    expect(invoiceFiscalStatus({ cfdiStatus: "stamped" })).toBe("stamped");
    expect(invoiceFiscalStatus({ cfdiStatus: "error" })).toBe("error");
    expect(invoiceFiscalStatus({ cfdiStatus: "unexpected_state" })).toBe("unknown");
  });
});

describe("invoiceFiscalQueryFilter", () => {
  it("builds server-side filter matching status precedence", () => {
    expect(invoiceFiscalQueryFilter("cancelled")).toEqual({
      anyOf: ["cfdi_status.eq.cancelled,cancellation_status.eq.accepted"],
    });

    expect(invoiceFiscalQueryFilter("cancellation_pending")).toEqual({
      equals: ["cancellation_status", "pending"],
      anyOf: ["cfdi_status.is.null,cfdi_status.neq.cancelled"],
    });

    const noCancellation = "cancellation_status.is.null,cancellation_status.not.in.(accepted,pending)";
    expect(invoiceFiscalQueryFilter("pending")).toEqual({
      anyOf: [noCancellation, "cfdi_status.is.null,cfdi_status.eq.pending"],
    });

    for (const status of ["stamping", "stamped", "error"] as const) {
      expect(invoiceFiscalQueryFilter(status)).toEqual({
        equals: ["cfdi_status", status],
        anyOf: [noCancellation],
      });
    }
  });
});
