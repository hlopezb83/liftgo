import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { createSupabaseChainMock, type SupabaseMockResponse } from "@/test/helpers/supabaseChain";

/**
 * Fase 2 de bloqueos explicables: el sobrepago (BL-11) se explica antes del
 * submit y, si el backend rechaza por una carrera, se muestra el mismo bloque
 * en vez de un toast técnico. Además verifica que errores no catalogados
 * emiten exactamente 1 toast (sin duplicar entre useEntityMutation y el form).
 */
const notifyErrorMock = vi.fn();
let insertResp: SupabaseMockResponse = { data: null, error: null };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: createSupabaseChainMock({
    tableResolvers: {
      payments: () => insertResp,
    },
  }),
}));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: (...args: unknown[]) => notifyErrorMock(...args),
  notifySuccess: vi.fn(),
  notifyInfo: vi.fn(),
  notifyWarning: vi.fn(),
  notifyValidation: vi.fn(),
  notifyAsync: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../cfdi/usePaymentComplement", () => ({
  useStampPaymentComplement: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  }),
}));

import { useRecordPaymentForm } from "../useRecordPaymentForm";

function renderForm(balance = 1000) {
  const { Wrapper } = createQueryWrapper();
  return renderHook(() =>
    useRecordPaymentForm({
      open: true,
      balance,
      ppdStamped: false,
      invoiceId: "inv-1",
      onOpenChange: vi.fn(),
    }),
    { wrapper: Wrapper },
  );
}

describe("useRecordPaymentForm · bloqueos explicables", () => {
  beforeEach(() => {
    insertResp = { data: null, error: null };
    notifyErrorMock.mockReset();
  });

  it("sin sobrepago no hay bloqueo", () => {
    const { result } = renderForm();
    expect(result.current.exceedsBalance).toBe(false);
    expect(result.current.amountBlock).toBeNull();
  });

  it("monto mayor al saldo produce el bloqueo explicable", () => {
    const { result } = renderForm(1000);
    act(() => result.current.setAmount("1200"));
    expect(result.current.exceedsBalance).toBe(true);
    expect(result.current.amountBlock?.code).toBe("payment_exceeds_balance");
    expect(result.current.amountBlock?.reason).toContain("1000.00");
  });

  it("rechazo del backend por saldo se muestra como bloqueo, con 0 toasts", async () => {
    insertResp = {
      data: null,
      error: new Error("El monto excede el saldo pendiente de la factura"),
    };
    const { result } = renderForm(1000);
    await act(async () => {
      await result.current.handleSubmit();
    });
    await waitFor(() => expect(result.current.amountBlock?.code).toBe("payment_exceeds_balance"));
    expect(notifyErrorMock).not.toHaveBeenCalled();
  });

  it("errores no catalogados emiten exactamente 1 toast (sin duplicado)", async () => {
    insertResp = {
      data: null,
      error: new Error("network timeout"),
    };
    const { result } = renderForm(1000);
    await act(async () => {
      await result.current.handleSubmit();
    });
    await waitFor(() => expect(notifyErrorMock).toHaveBeenCalledTimes(1));
    expect(result.current.amountBlock).toBeNull();
  });
});
