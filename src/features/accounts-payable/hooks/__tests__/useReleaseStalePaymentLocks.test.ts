import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { exportablePayableQueries } from "../useExportablePayables";
import { PAYMENT_BATCHES_QK } from "../usePaymentBatches";
import { supplierBillKeys } from "../useSupplierBills";

const { callRpcMock, notifySuccessMock, notifyErrorMock } = vi.hoisted(() => ({
  callRpcMock: vi.fn(),
  notifySuccessMock: vi.fn(),
  notifyErrorMock: vi.fn(),
}));

vi.mock("@/lib/rpc", () => ({
  callRpc: callRpcMock,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: notifySuccessMock,
  notifyError: notifyErrorMock,
}));

import {
  STALE_LOCK_HOURS,
  useReleasablePaymentLocksCount,
  useReleaseStalePaymentLocks,
} from "../useReleaseStalePaymentLocks";

describe("useReleaseStalePaymentLocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queries count_releasable_payment_locks with STALE_LOCK_HOURS = 24", async () => {
    callRpcMock.mockResolvedValue(3);
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useReleasablePaymentLocksCount(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(STALE_LOCK_HOURS).toBe(24);
    expect(result.current.data).toBe(3);
    expect(callRpcMock).toHaveBeenCalledWith("count_releasable_payment_locks", {
      p_older_than_hours: 24,
    });
  });

  it("notifies singular, plural, and zero-count messages and invalidates all 5 keys", async () => {
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useReleaseStalePaymentLocks(), { wrapper: Wrapper });

    callRpcMock.mockResolvedValueOnce(0);
    await act(async () => {
      await result.current.mutateAsync(undefined);
    });
    expect(notifySuccessMock).toHaveBeenLastCalledWith("No había bloqueos de pago liberables");
    expect(callRpcMock).toHaveBeenLastCalledWith("release_stale_payment_locks", { p_older_than_hours: 24 });

    callRpcMock.mockResolvedValueOnce(1);
    await act(async () => {
      await result.current.mutateAsync(12);
    });
    expect(notifySuccessMock).toHaveBeenLastCalledWith("Se liberó 1 factura");
    expect(callRpcMock).toHaveBeenLastCalledWith("release_stale_payment_locks", { p_older_than_hours: 12 });

    callRpcMock.mockResolvedValueOnce(4);
    await act(async () => {
      await result.current.mutateAsync(24);
    });
    expect(notifySuccessMock).toHaveBeenLastCalledWith("Se liberaron 4 facturas");

    for (const queryKey of [
      supplierBillKeys.all,
      exportablePayableQueries.keys.all,
      PAYMENT_BATCHES_QK,
      ["releasable_payment_locks", 24],
      ["accounts_payable_kpis"],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }
  });
});
