import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { satCodeForMethod } from "../../lib/paymentMethods";
import { createQueryWrapper } from "@/test/helpers/queryClient";

const createPaymentMutate = vi.fn();
const stampMutate = vi.fn();
const notifyErrorMock = vi.fn();
const notifyValidationMock = vi.fn();
const rpcMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: (...args: unknown[]) => notifyErrorMock(...args),
  notifySuccess: vi.fn(),
  notifyInfo: vi.fn(),
  notifyWarning: vi.fn(),
  notifyValidation: (...args: unknown[]) => notifyValidationMock(...args),
  notifyAsync: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Interfaz completa de los hooks mockeados: si el componente lee isError /
// reset / isSuccess para deshabilitar el botón o resetear el form, los tests
// deben verlo (mocks parciales enmascaran regresiones).
vi.mock("../usePayments", () => ({
  useCreatePayment: () => ({
    mutate: createPaymentMutate,
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  }),
}));
vi.mock("../cfdi/usePaymentComplement", () => ({
  useStampPaymentComplement: () => ({
    mutate: stampMutate,
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  }),
}));

import { useRecordPaymentForm } from "../useRecordPaymentForm";

function renderForm(overrides: Partial<Parameters<typeof useRecordPaymentForm>[0]> = {}) {
  const { Wrapper } = createQueryWrapper();
  return renderHook(
    (props: Parameters<typeof useRecordPaymentForm>[0]) => useRecordPaymentForm(props),
    {
      wrapper: Wrapper,
      initialProps: {
        open: true,
        balance: 1500,
        ppdStamped: false,
        invoiceId: "inv-1",
        onOpenChange: vi.fn(),
        ...overrides,
      },
    },
  );
}

describe("useRecordPaymentForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcMock.mockResolvedValue({ data: [], error: null });
  });

  it("amount inicial = balance.toFixed(2)", () => {
    const { result } = renderForm({ balance: 1234.5 });
    expect(result.current.amount).toBe("1234.50");
  });

  it("conserva la captura y valida con el saldo nuevo mientras el diálogo sigue abierto", async () => {
    const { result, rerender } = renderForm({ balance: 100, invoiceCurrency: "USD", invoiceExchangeRate: 17 });
    act(() => {
      result.current.setExchangeRate("17.5");
      result.current.setReference("REF-1");
      result.current.setAmount("80");
    });
    const refreshed = { open: true, balance: 50, ppdStamped: false, invoiceId: "inv-1", invoiceCurrency: "USD",
      invoiceExchangeRate: 18, onOpenChange: vi.fn() };
    rerender(refreshed);
    expect(result.current).toMatchObject({ amount: "80", reference: "REF-1", exchangeRate: "17.5", isDirty: true, exceedsBalance: true });
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).not.toHaveBeenCalled();
    rerender({ ...refreshed, open: false });
    rerender(refreshed);
    expect(result.current).toMatchObject({ amount: "50.00", reference: "", exchangeRate: "18", isDirty: false, exceedsBalance: false });
  });

  it("protege una edición del tipo de cambio aunque sea el único campo cambiado", () => {
    const { result } = renderForm({ invoiceCurrency: "USD", invoiceExchangeRate: 17 });
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.setExchangeRate("17.5"));
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.setExchangeRate("17"));
    expect(result.current.isDirty).toBe(false);
  });

  it("cambiar method sincroniza paymentFormSat vía satCodeForMethod", () => {
    const { result } = renderForm();
    expect(result.current.paymentFormSat).toBe(satCodeForMethod("transfer"));
    act(() => result.current.setMethod("cash"));
    expect(result.current.paymentFormSat).toBe("01");
    act(() => result.current.setMethod("check"));
    expect(result.current.paymentFormSat).toBe("02");
  });

  it("submit con monto 0 → notifyError, no llama createPayment", async () => {
    const { result } = renderForm({ balance: 0 });
    act(() => result.current.setAmount("0"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({ message: "Monto inválido" });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });

  it("submit con USD usa el exchangeRate provisto en el payload", async () => {
    const { result } = renderForm({ invoiceCurrency: "USD" });
    expect(result.current.currency).toBe("USD");
    act(() => {
      result.current.setExchangeRate("17.5");
    });
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).toHaveBeenCalledTimes(1);
    const [payload] = createPaymentMutate.mock.calls[0];
    expect(payload.currency).toBe("USD");
    expect(payload.exchange_rate).toBe(17.5);
  });

  it("submit con USD y exchangeRate '0' → notifyError, no llama createPayment", async () => {
    const { result } = renderForm({ invoiceCurrency: "USD" });
    act(() => {
      result.current.setExchangeRate("0");
    });
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({ message: "Tipo de cambio inválido" });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });

  it("submit con USD y exchangeRate vacío → notifyError", async () => {
    const { result } = renderForm({ invoiceCurrency: "USD" });
    act(() => {
      result.current.setExchangeRate("");
    });
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({ message: "Tipo de cambio inválido" });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });

  // C-1: divisa bloqueada. setCurrency debe ser no-op y payload debe respetar la factura.
  it("C-1 currency bloqueada a la moneda de la factura; setCurrency es no-op", async () => {
    const { result } = renderForm({ invoiceCurrency: "MXN" });
    expect(result.current.currency).toBe("MXN");
    expect(result.current.lockedCurrency).toBe("MXN");
    act(() => result.current.setCurrency("USD"));
    expect(result.current.currency).toBe("MXN");
    await act(async () => { await result.current.handleSubmit(); });
    const [payload] = createPaymentMutate.mock.calls[0];
    expect(payload.currency).toBe("MXN");
    expect(payload.exchange_rate).toBe(1);
  });


  // R7 Bloque 14: TC de la factura se usa como valor inicial del pago.
  it("USD con invoiceExchangeRate=17.25 prellena exchangeRate", () => {
    const { result } = renderForm({ invoiceCurrency: "USD", invoiceExchangeRate: 17.25 });
    expect(result.current.exchangeRate).toBe("17.25");
  });

  it("MXN ignora invoiceExchangeRate y usa '1'", () => {
    const { result } = renderForm({ invoiceCurrency: "MXN", invoiceExchangeRate: 99 });
    expect(result.current.exchangeRate).toBe("1");
  });

  it("USD sin invoiceExchangeRate y sin Banxico cae a '' (nunca '1')", () => {
    const { result } = renderForm({ invoiceCurrency: "USD", invoiceExchangeRate: null });
    expect(result.current.exchangeRate).toBe("");
  });

  it("USD con invoiceExchangeRate=1 ignora 1 y prellena desde Banxico DOF SF60653", async () => {
    rpcMock.mockResolvedValue({
      data: [{ series_id: "SF60653", currency: "USD", rate_date: "2026-12-01", rate: 20.145, source: "banxico", fetched_at: "2026-12-01T12:00:00Z" }],
      error: null,
    });
    const { result } = renderForm({ invoiceCurrency: "USD", invoiceExchangeRate: 1 });
    await vi.waitFor(() => expect(result.current.exchangeRate).toBe("20.145"));
    expect(result.current.isDirty).toBe(false);
  });

  it("submit con USD y exchangeRate '1' → notifyValidation, no llama createPayment", async () => {
    const { result } = renderForm({ invoiceCurrency: "USD" });
    act(() => {
      result.current.setExchangeRate("1");
    });
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({
      message: "El tipo de cambio no puede ser 1 para moneda extranjera.",
    });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });


  it("submit válido llama createPayment con payload correcto", async () => {
    const { result } = renderForm({ balance: 500 });
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).toHaveBeenCalledTimes(1);
    const [payload] = createPaymentMutate.mock.calls[0];
    expect(payload).toMatchObject({
      invoice_id: "inv-1",
      amount: 500,
      payment_method: "transfer",
      payment_form_sat: "03",
      currency: "MXN",
      exchange_rate: 1,
    });
  });

  // BL-11: rechazar sobrepagos en el borde del cliente. El trigger DB es la
  // red de seguridad; este test cubre la UX inmediata (mensaje explícito).
  it("submit con monto mayor al saldo → notifyValidation, no llama createPayment", async () => {
    const { result } = renderForm({ balance: 500 });
    act(() => result.current.setAmount("600"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({
      message: expect.stringContaining("excede el saldo pendiente"),
    });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });

  it("submit con monto == saldo (tolerancia centavo) sí llama createPayment", async () => {
    const { result } = renderForm({ balance: 500 });
    act(() => result.current.setAmount("500.01"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("excede") }),
    );
    expect(createPaymentMutate).toHaveBeenCalledTimes(1);
  });
  it.each([false, true])("conserva la fecha de un pago anterior al emitir (PPD timbrada: %s)", async (ppdStamped) => {
    const { result } = renderForm({ balance: 500, invoiceIssuedAt: "2026-09-01", ppdStamped });
    act(() => result.current.setDate(new Date(2026, 7, 31)));
    expect(result.current.isBeforeIssueDate).toBe(true);
    expect(result.current.canAutoStampRep).toBe(false);
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ invoice_id: "inv-1", payment_date: "2026-08-31", amount: 500 }),
      expect.any(Object),
    );
    expect(notifyValidationMock).not.toHaveBeenCalled();
    await createPaymentMutate.mock.calls[0][1].onSuccess({ id: "pay-1" });
    expect(stampMutate).not.toHaveBeenCalled();
  });

  it("mantiene el timbrado automático PPD para un pago el día de emisión", async () => {
    const { result } = renderForm({ balance: 500, invoiceIssuedAt: "2026-09-01", ppdStamped: true });
    act(() => result.current.setDate(new Date(2026, 8, 1)));
    expect(result.current.isBeforeIssueDate).toBe(false);
    expect(result.current.canAutoStampRep).toBe(true);
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).toHaveBeenCalledTimes(1);
    await createPaymentMutate.mock.calls[0][1].onSuccess({ id: "pay-1" });
    expect(stampMutate).toHaveBeenCalledExactlyOnceWith("pay-1");
  });

  it("submit con issued_at antiguo sí llama createPayment", async () => {
    const { result } = renderForm({ balance: 500, invoiceIssuedAt: "2000-01-01" });
    act(() => result.current.setAmount("100"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(createPaymentMutate).toHaveBeenCalledTimes(1);
  });

  it("FIN-A4: prioriza Banxico DOF sobre invoiceExchangeRate y actualiza al cambiar fecha si no fue editado", async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: [{ series_id: "SF60653", currency: "USD", rate_date: "2026-12-01", rate: 20.15, source: "banxico", fetched_at: "2026-12-01T12:00:00Z" }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ series_id: "SF60653", currency: "USD", rate_date: "2026-11-28", rate: 19.95, source: "banxico", fetched_at: "2026-11-28T12:00:00Z" }],
        error: null,
      });

    const { result } = renderForm({ invoiceCurrency: "USD", invoiceExchangeRate: 17.25 });
    await vi.waitFor(() => expect(result.current.exchangeRate).toBe("20.15"));
    expect(result.current.banxicoRate).toBe(20.15);

    act(() => result.current.setDate(new Date(2026, 10, 28)));
    await vi.waitFor(() => expect(result.current.exchangeRate).toBe("19.95"));

    act(() => result.current.setExchangeRate("20.5"));
    expect(result.current.exchangeRate).toBe("20.5");
    act(() => result.current.applySuggestedRate());
    expect(result.current.exchangeRate).toBe("19.95");
  });

  it("rechaza montos con más de 2 decimales sin truncar silenciosamente", async () => {
    const { result } = renderForm({ balance: 500 });
    act(() => result.current.setAmount("100.123"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).toHaveBeenCalledWith({
      message: "El monto solo puede tener hasta 2 decimales.",
    });
    expect(createPaymentMutate).not.toHaveBeenCalled();
  });

  it("acepta montos con hasta 2 decimales y los envía exactamente", async () => {
    const { result } = renderForm({ balance: 500 });
    act(() => result.current.setAmount("100.12"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(notifyValidationMock).not.toHaveBeenCalled();
    expect(createPaymentMutate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ invoice_id: "inv-1", amount: 100.12 }),
      expect.any(Object),
    );
  });
});
