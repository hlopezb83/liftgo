import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";

const state = vi.hoisted(() => ({
  registerMutateAsync: vi.fn(),
  uploadMutateAsync: vi.fn(),
  removeSupplierReceipt: vi.fn(),
  notifyWarning: vi.fn(),
  capturedOnBusinessBlock: undefined as ((block: BusinessBlock) => void) | undefined,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyWarning: state.notifyWarning,
}));

vi.mock("../useRegisterSupplierPayment", () => ({
  useRegisterSupplierPayment: (opts?: {
    onBusinessBlock?: (block: BusinessBlock) => void;
  }) => {
    state.capturedOnBusinessBlock = opts?.onBusinessBlock;
    return {
      mutateAsync: state.registerMutateAsync,
      isPending: false,
    };
  },
}));

vi.mock("../useUploadSupplierReceipt", () => ({
  useUploadSupplierReceipt: () => ({
    mutateAsync: state.uploadMutateAsync,
    isPending: false,
  }),
  removeSupplierReceipt: state.removeSupplierReceipt,
}));

import type { SupplierPaymentFormData } from "../../lib/supplierPaymentSchema";
import { useSubmitSupplierPayment } from "../useSubmitSupplierPayment";

const BASE_FORM: SupplierPaymentFormData = {
  amount: 1500,
  payment_date: new Date(2026, 4, 10),
  payment_method: "transferencia",
  bank_account: "acc-1",
  reference: "REF-100",
  receipt_url: "",
  notes: "Pago parcial",
};

describe("useSubmitSupplierPayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.capturedOnBusinessBlock = undefined;
    state.uploadMutateAsync.mockResolvedValue({ path: "receipts/bill-1/comp.pdf" });
    state.registerMutateAsync.mockResolvedValue({ id: "pay-1" });
    state.removeSupplierReceipt.mockResolvedValue({ error: null });
  });

  it("uploads receipt, persists storage path (not signed URL), and calls onCompleted", async () => {
    const onCompleted = vi.fn();
    const file = new File(["pdf"], "comp.pdf", { type: "application/pdf" });
    const { result } = renderHook(() => useSubmitSupplierPayment({ billId: "bill-1" }));

    await act(async () => {
      await result.current.submitPayment(BASE_FORM, file, onCompleted);
    });

    expect(state.uploadMutateAsync).toHaveBeenCalledWith({
      file,
      billId: "bill-1",
    });
    expect(state.registerMutateAsync).toHaveBeenCalledWith({
      bill_id: "bill-1",
      amount: 1500,
      payment_date: "2026-05-10",
      payment_method: "transferencia",
      bank_account: "acc-1",
      reference: "REF-100",
      receipt_url: "receipts/bill-1/comp.pdf",
      notes: "Pago parcial",
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(state.removeSupplierReceipt).not.toHaveBeenCalled();
  });

  it("rolls back uploaded receipt via removeSupplierReceipt when payment registration fails", async () => {
    const onCompleted = vi.fn();
    const file = new File(["pdf"], "comp.pdf", { type: "application/pdf" });
    state.registerMutateAsync.mockRejectedValueOnce(new Error("saldo insuficiente"));
    const { result } = renderHook(() => useSubmitSupplierPayment({ billId: "bill-1" }));

    await act(async () => {
      await result.current.submitPayment(BASE_FORM, file, onCompleted);
    });

    expect(onCompleted).not.toHaveBeenCalled();
    expect(state.removeSupplierReceipt).toHaveBeenCalledWith(
      "receipts/bill-1/comp.pdf",
    );
    expect(state.notifyWarning).not.toHaveBeenCalled();
  });

  it("calls notifyWarning when rollback cleanup removeSupplierReceipt fails", async () => {
    const onCompleted = vi.fn();
    const file = new File(["pdf"], "comp.pdf", { type: "application/pdf" });
    const cleanupErr = new Error("storage delete denied");
    state.registerMutateAsync.mockRejectedValueOnce(new Error("payment failed"));
    state.removeSupplierReceipt.mockResolvedValueOnce({ error: cleanupErr });
    const { result } = renderHook(() => useSubmitSupplierPayment({ billId: "bill-1" }));

    await act(async () => {
      await result.current.submitPayment(BASE_FORM, file, onCompleted);
    });

    expect(state.notifyWarning).toHaveBeenCalledWith(
      "No se pudo limpiar el comprobante",
      {
        error: cleanupErr,
        description:
          "El pago no se registró. Contacta a soporte para revisar el archivo subido.",
      },
    );
  });

  it("captures onBusinessBlock into serverBlock and clears it on next submitPayment", async () => {
    const onCompleted = vi.fn();
    const { result } = renderHook(() => useSubmitSupplierPayment({ billId: "bill-1" }));

    act(() => {
      state.capturedOnBusinessBlock?.({
        code: "payment_exceeds_balance",
        action: "No se pudo registrar el pago",
        reason: "raw reason",
        nextStep: "raw nextStep",
        tone: "warning",
      });
    });

    expect(result.current.serverBlock).toMatchObject({
      code: "payment_exceeds_balance",
      action: "No se pudo registrar el pago",
      reason: "El saldo pendiente cambió antes de que se guardara el pago.",
      nextStep:
        "Revisa el saldo actualizado que aparece arriba y confirma el monto antes de volver a intentar.",
      tone: "warning",
    });

    await act(async () => {
      await result.current.submitPayment(BASE_FORM, null, onCompleted);
    });
    expect(result.current.serverBlock).toBeNull();
  });
});
