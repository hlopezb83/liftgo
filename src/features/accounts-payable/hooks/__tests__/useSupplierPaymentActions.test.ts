import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupplierPayment } from "../useSupplierBill";

const {
  useUserRoleMock,
  useReconciliationStatusMock,
  useDeleteSupplierPaymentMock,
  rejectMutateMock,
  resetMutateMock,
  deleteMutateMock,
} = vi.hoisted(() => ({
  useUserRoleMock: vi.fn(),
  useReconciliationStatusMock: vi.fn(),
  useDeleteSupplierPaymentMock: vi.fn(),
  rejectMutateMock: vi.fn(),
  resetMutateMock: vi.fn(),
  deleteMutateMock: vi.fn(),
}));

vi.mock("@/features/users", () => ({
  useUserRole: useUserRoleMock,
}));

vi.mock("@/features/bank-reconciliation", () => ({
  useReconciliationStatus: useReconciliationStatusMock,
}));

vi.mock("../useDeleteSupplierPayment", () => ({
  useDeleteSupplierPayment: useDeleteSupplierPaymentMock,
}));

vi.mock("../useSupplierRepMutations", () => ({
  useRejectSupplierRep: () => ({ mutate: rejectMutateMock }),
  useResetSupplierRep: () => ({ mutate: resetMutateMock }),
}));

import { useSupplierPaymentActions } from "../useSupplierPaymentActions";

function makePayment(overrides: Partial<SupplierPayment> = {}): SupplierPayment {
  return {
    id: "pay-1",
    rep_status: null,
    ...overrides,
  } as SupplierPayment;
}

describe("useSupplierPaymentActions", () => {
  let capturedOnBusinessBlock: ((block: { action: string; reason: string; nextStep: string }) => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    capturedOnBusinessBlock = undefined;
    useUserRoleMock.mockReturnValue({ data: "admin" });
    useReconciliationStatusMock.mockReturnValue({ data: null });
    useDeleteSupplierPaymentMock.mockImplementation(
      (opts?: { onBusinessBlock?: (b: { action: string; reason: string; nextStep: string }) => void }) => {
        capturedOnBusinessBlock = opts?.onBusinessBlock;
        return { mutate: deleteMutateMock };
      },
    );
  });

  it("derives role permissions and prioritizes rep_status === received over billCancelled", () => {
    useUserRoleMock.mockReturnValue({ data: "administrativo" });
    const { result } = renderHook(() =>
      useSupplierPaymentActions(makePayment({ rep_status: "received" }), "bill-1", true),
    );

    expect(result.current.canAct).toBe(true);
    expect(result.current.isAdmin).toBe(false);
    expect(result.current.repStatus).toBe("received");
    expect(result.current.canDelete).toBe(false);
    expect(result.current.deleteBlocked).toContain("REP");
  });

  it("blocks deletion when billCancelled is true and allows admin otherwise", () => {
    const cancelled = renderHook(() =>
      useSupplierPaymentActions(makePayment(), "bill-1", true),
    );
    expect(cancelled.result.current.canDelete).toBe(false);
    expect(cancelled.result.current.deleteBlocked).toContain("cancelada");

    const allowed = renderHook(() =>
      useSupplierPaymentActions(makePayment(), "bill-1", false),
    );
    expect(allowed.result.current.repStatus).toBe("not_required");
    expect(allowed.result.current.canDelete).toBe(true);
    expect(allowed.result.current.deleteBlocked).toBeNull();
  });

  it("formats reconciledMsg with and without bank_last4", () => {
    useReconciliationStatusMock.mockReturnValueOnce({
      data: { bank_account_name: "BBVA", bank_last4: "4321", matched_at: "2026-12-01T18:00:00Z" },
    });
    const withLast4 = renderHook(() =>
      useSupplierPaymentActions(makePayment(), "bill-1", false),
    );
    expect(withLast4.result.current.reconciledMsg).toContain("BBVA ····4321");

    useReconciliationStatusMock.mockReturnValueOnce({
      data: { bank_account_name: "Santander", bank_last4: null, matched_at: "2026-12-01T18:00:00Z" },
    });
    const withoutLast4 = renderHook(() =>
      useSupplierPaymentActions(makePayment(), "bill-1", false),
    );
    expect(withoutLast4.result.current.reconciledMsg).toContain("Santander el ");
    expect(withoutLast4.result.current.reconciledMsg).not.toContain("····");
  });

  it("handles server business block and closes dialogs on mutation success", () => {
    const { result } = renderHook(() =>
      useSupplierPaymentActions(makePayment(), "bill-1", false),
    );

    act(() => {
      result.current.setRejectOpen(true);
      result.current.setResetOpen(true);
      result.current.setDeleteOpen(true);
    });

    act(() => {
      capturedOnBusinessBlock?.({
        action: "No puedes eliminar",
        reason: "Bloqueado por BD",
        nextStep: "Reintenta luego",
      });
    });
    expect(result.current.deleteOpen).toBe(false);
    expect(result.current.canDelete).toBe(false);
    expect(result.current.deleteBlocked).toContain("Bloqueado por BD");

    act(() => {
      result.current.setDeleteOpen(true);
      result.current.confirmReject("XML inválido");
      result.current.confirmReset();
      result.current.confirmDelete();
    });

    const rejectCall = rejectMutateMock.mock.calls[0];
    const resetCall = resetMutateMock.mock.calls[0];
    const deleteCall = deleteMutateMock.mock.calls[0];
    expect(rejectCall[0]).toEqual({ paymentId: "pay-1", notes: "XML inválido", billId: "bill-1" });
    expect(resetCall[0]).toEqual({ paymentId: "pay-1", billId: "bill-1" });
    expect(deleteCall[0]).toEqual({ paymentId: "pay-1", billId: "bill-1" });

    act(() => {
      rejectCall[1].onSuccess();
      resetCall[1].onSuccess();
      deleteCall[1].onSuccess();
    });
    expect(result.current.rejectOpen).toBe(false);
    expect(result.current.resetOpen).toBe(false);
    expect(result.current.deleteOpen).toBe(false);
  });
});
