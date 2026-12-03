import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { maintenanceInvalidationKeys } from "../../lib/maintenanceInvalidationKeys";

const mockCallRpc = vi.fn();
const mockNotifySuccess = vi.fn();
const mockNotifyError = vi.fn();

vi.mock("@/lib/rpc", () => ({
  callRpc: (...args: unknown[]) => mockCallRpc(...args),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
}));

import { useReopenWorkOrder } from "../useReopenWorkOrder";

describe("useReopenWorkOrder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls reopen_work_order RPC, invalidates maintenance keys, and shows success toast", async () => {
    mockCallRpc.mockResolvedValue(undefined);
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useReopenWorkOrder(), { wrapper: Wrapper });
    let returnedId: string | undefined;
    await act(async () => {
      returnedId = await result.current.mutateAsync({
        id: "wo-55",
        reason: "Faltó registrar refacción",
      });
    });

    expect(returnedId).toBe("wo-55");
    expect(mockCallRpc).toHaveBeenCalledWith("reopen_work_order", {
      p_log_id: "wo-55",
      p_reason: "Faltó registrar refacción",
    });
    for (const key of maintenanceInvalidationKeys) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
    }
    expect(mockNotifySuccess).toHaveBeenCalledWith("Orden de trabajo reabierta");
  });

  it("notifies error when reopen_work_order fails", async () => {
    mockCallRpc.mockRejectedValue(new Error("ADMIN_REQUIRED"));
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useReopenWorkOrder(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: "wo-55", reason: "Error" }),
      ).rejects.toThrow("ADMIN_REQUIRED");
    });

    expect(mockNotifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "No se pudo reabrir la orden de trabajo",
      }),
    );
  });
});
