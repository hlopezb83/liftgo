import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  notifyError: vi.fn(),
  notifyValidation: vi.fn(),
  backfillStampSnapshot: vi.fn(),
  getMissingStampFields: vi.fn(),
  classifyFacturapiError: vi.fn(),
  mutate: vi.fn(),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: state.notifyError,
  notifyValidation: state.notifyValidation,
}));

vi.mock("../../../lib/backfillStampSnapshot", () => ({
  backfillStampSnapshot: state.backfillStampSnapshot,
}));

vi.mock("../../../lib/cfdiPrechecks", () => ({
  getMissingStampFields: state.getMissingStampFields,
}));

vi.mock("../../../lib/facturapiErrors", () => ({
  classifyFacturapiError: state.classifyFacturapiError,
}));

vi.mock("../../cfdi/useStampCfdi", () => ({
  useStampCfdi: () => ({
    mutate: state.mutate,
    isPending: false,
  }),
}));

import type { InvoiceForStamping } from "../../../lib/cfdiPrechecks";
import { useStampInvoiceFlow } from "../useStampInvoiceFlow";

const BASE_INVOICE = {
  id: "inv-1",
  customer_id: "cust-1",
  receptor_rfc: "XAXX010101000",
  receptor_razon_social: "PUBLICO EN GENERAL",
  receptor_domicilio_fiscal_cp: "64000",
  receptor_regimen_fiscal: "616",
} as unknown as InvoiceForStamping;

describe("useStampInvoiceFlow", () => {
  const refetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    state.backfillStampSnapshot.mockResolvedValue(BASE_INVOICE);
    state.getMissingStampFields.mockReturnValue([]);
    state.classifyFacturapiError.mockReturnValue({
      kind: "receptor_data",
      code: "CFDI40148",
      title: "CP inválido",
      message: "El código postal del receptor no coincide.",
      raw: "CFDI40148",
    });
  });

  it("ignores undefined invoice", async () => {
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(undefined);
    });

    expect(state.backfillStampSnapshot).not.toHaveBeenCalled();
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it("blocks concurrent double-clicks via inFlightRef while backfill is pending", async () => {
    let resolveBackfill: (val: InvoiceForStamping) => void = () => {};
    state.backfillStampSnapshot.mockImplementation(
      () =>
        new Promise<InvoiceForStamping>((resolve) => {
          resolveBackfill = resolve;
        }),
    );

    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    let firstPromise: Promise<void> | undefined;
    act(() => {
      firstPromise = result.current.run(BASE_INVOICE);
      void result.current.run(BASE_INVOICE);
    });

    expect(state.backfillStampSnapshot).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBackfill(BASE_INVOICE);
      await firstPromise;
    });

    expect(state.mutate).toHaveBeenCalledTimes(1);
  });

  it("resets inFlightRef, calls notifyValidation and refetch, and aborts when fields are missing", async () => {
    state.getMissingStampFields.mockReturnValue(["RFC", "Código postal"]);
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });

    expect(state.notifyValidation).toHaveBeenCalledWith({
      title: "Faltan datos para timbrar",
      message: "Completa en el cliente o en la factura: RFC, Código postal.",
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(state.mutate).not.toHaveBeenCalled();

    // Subsequent call succeeds after ref reset
    state.getMissingStampFields.mockReturnValue([]);
    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });
    expect(state.mutate).toHaveBeenCalledTimes(1);
  });

  it("calls refetch when backfill hydrates a new invoice object", async () => {
    const hydrated = { ...BASE_INVOICE, receptor_rfc: "CACX7605101P8" };
    state.backfillStampSnapshot.mockResolvedValue(hydrated);
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(state.mutate).toHaveBeenCalledWith("inv-1", expect.any(Object));
  });

  it("suppresses benign stamp errors without opening stampError dialog", async () => {
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });

    const callbacks = state.mutate.mock.calls[0]?.[1] as {
      onError: (err: unknown) => void;
      onSettled: () => void;
    };

    act(() => {
      callbacks.onError(new Error("Invoice already stamped"));
      callbacks.onError(new Error("Timbrado en proceso"));
      callbacks.onError(Object.assign(new Error("Pendiente PAC"), { code: "PAC_PENDING" }));
      callbacks.onError(Object.assign(new Error("Requiere conciliación"), { code: "STAMP_RECOVERY_REQUIRED" }));
      callbacks.onSettled();
    });

    expect(result.current.stampError).toBeNull();
    expect(state.classifyFacturapiError).not.toHaveBeenCalled();
  });

  it("sets classified PAC stampError dialog state and clears it on clearStampError", async () => {
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });

    const callbacks = state.mutate.mock.calls[0]?.[1] as {
      onError: (err: unknown) => void;
      onSettled: () => void;
    };
    const pacErr = new Error("CFDI40148: DomicilioFiscalReceptor inválido");

    act(() => {
      callbacks.onError(pacErr);
      callbacks.onSettled();
    });

    expect(state.classifyFacturapiError).toHaveBeenCalledWith(
      "CFDI40148: DomicilioFiscalReceptor inválido",
    );
    expect(result.current.stampError).toEqual({
      error: pacErr,
      message: "El código postal del receptor no coincide.",
      kind: "receptor_data",
      customerId: "cust-1",
      receptor: {
        rfc: "XAXX010101000",
        razonSocial: "PUBLICO EN GENERAL",
        cp: "64000",
        regimenFiscal: "616",
      },
    });

    act(() => {
      result.current.clearStampError();
    });
    expect(result.current.stampError).toBeNull();
  });

  it("notifies error and resets inFlightRef if backfillStampSnapshot rejects", async () => {
    const err = new Error("network down");
    state.backfillStampSnapshot.mockRejectedValueOnce(err);
    const { result } = renderHook(() => useStampInvoiceFlow(refetch));

    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });

    expect(state.notifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        error: err,
        title: "No se pudo preparar la factura",
      }),
    );

    // Next run is unblocked
    state.backfillStampSnapshot.mockResolvedValueOnce(BASE_INVOICE);
    await act(async () => {
      await result.current.run(BASE_INVOICE);
    });
    expect(state.mutate).toHaveBeenCalledTimes(1);
  });
});
