import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRecurringInvoiceWorkflow } from "../useRecurringInvoiceWorkflow";
import type { RecurringPreviewLine, RecurringPreviewResponse } from "../usePreviewRecurringInvoices";

const { generate, preview, cancelPreview, previewState } = vi.hoisted(() => {
  const previewState = { data: undefined as RecurringPreviewResponse | undefined };
  return {
    generate: vi.fn(),
    preview: vi.fn(),
    cancelPreview: vi.fn(() => { previewState.data = undefined; }),
    previewState,
  };
});
vi.mock("../useGenerateRecurringInvoices", () => ({ useGenerateRecurringInvoices: () => ({ mutate: generate }) }));
vi.mock("../usePreviewRecurringInvoices", () => ({ usePreviewRecurringInvoices: () => ({
  mutate: preview, cancel: cancelPreview, data: previewState.data,
}) }));
vi.mock("@/lib/ui/appFeedback", () => ({ notifySuccess: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  previewState.data = undefined;
});

function previewLine(overrides: Partial<RecurringPreviewLine> = {}): RecurringPreviewLine {
  return {
    bookingId: "11111111-1111-4111-8111-111111111111",
    bookingCode: "RSV-0101",
    customerId: "customer-1",
    customerName: "Cliente Alfa",
    forkliftName: "Montacargas 1",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    periodLabel: "Noviembre 2026",
    monthlyRate: 1000,
    billedAmount: 1000,
    isProrated: false,
    eligible: true,
    ...overrides,
  };
}

describe("review after partial recurring generation", () => {
  it("never replays a consumed period when the same booking also has a failed period", () => {
    const setPreviewOpen = vi.fn();
    const setResultOpen = vi.fn();
    const { result } = renderHook(() => useRecurringInvoiceWorkflow(setPreviewOpen, setResultOpen));
    const selections = [
      { bookingId: "same-booking", periodStart: "2026-11-01", expectedFingerprint: "november" },
      { bookingId: "same-booking", periodStart: "2026-12-01", expectedFingerprint: "december" },
    ];
    act(() => result.current.handleConfirm(selections, false, { includeFuturePeriods: true, futureThroughMonth: "2026-12" }));
    expect(generate).toHaveBeenCalledTimes(1);
    act(() => generate.mock.calls[0][1].onSuccess({
      invoicesCreated: 1,
      created: [{ bookingIds: ["same-booking"], invoiceId: "created-november" }],
      failed: [{ bookingIds: ["same-booking"], error: "December could not be created" }],
    }));
    expect(setResultOpen).toHaveBeenLastCalledWith(true);
    act(() => result.current.handleRetry());
    expect(generate).toHaveBeenCalledTimes(1);
    expect(setResultOpen).toHaveBeenLastCalledWith(false);
    expect(setPreviewOpen).toHaveBeenLastCalledWith(true);
    expect(preview).toHaveBeenCalledExactlyOnceWith();
  });

  it("conserva las etiquetas al cambiar o cancelar la vista previa y las reemplaza sólo tras otro éxito", () => {
    const original = previewLine();
    previewState.data = { period: "2026-11", lines: [original] };
    const { result, rerender } = renderHook(() => useRecurringInvoiceWorkflow(vi.fn(), vi.fn()));
    const firstDetails = [{ bookingId: original.bookingId, bookingCode: "RSV-0101", customerName: "Cliente Alfa" }];

    act(() => result.current.handleConfirm([{ bookingId: original.bookingId, periodStart: original.periodStart }]));
    expect(result.current.resultBookingDetails).toEqual([]);

    // La respuesta debe conservar los valores capturados al confirmar,
    // incluso si la vista previa original cambia antes de terminar.
    original.bookingCode = "RSV-CAMBIADA";
    original.customerName = "Cliente posterior";
    previewState.data = { period: "2026-12", lines: [previewLine({ bookingCode: "RSV-NUEVA" })] };
    rerender();
    act(() => result.current.previewRecurring.cancel());
    rerender();
    act(() => generate.mock.calls[0][1].onSuccess({
      failed: [{ bookingIds: [original.bookingId], error: "No se pudo generar la factura" }],
    }));
    expect(result.current.resultBookingDetails).toEqual(firstDetails);

    const next = previewLine({
      bookingId: "22222222-2222-4222-8222-222222222222",
      bookingCode: "RSV-0102",
      customerName: "Cliente Beta",
    });
    previewState.data = { period: "2026-11", lines: [next] };
    rerender();
    expect(result.current.resultBookingDetails).toEqual(firstDetails);
    act(() => result.current.handleConfirm([{ bookingId: next.bookingId, periodStart: next.periodStart }]));
    expect(result.current.resultBookingDetails).toEqual(firstDetails);

    act(() => result.current.previewRecurring.cancel());
    rerender();
    expect(result.current.resultBookingDetails).toEqual(firstDetails);
    act(() => generate.mock.calls[1][1].onSuccess({
      failed: [{ bookingIds: [next.bookingId], error: "No se pudo generar la factura" }],
    }));
    expect(result.current.resultBookingDetails).toEqual([
      { bookingId: next.bookingId, bookingCode: "RSV-0102", customerName: "Cliente Beta" },
    ]);
  });
});
