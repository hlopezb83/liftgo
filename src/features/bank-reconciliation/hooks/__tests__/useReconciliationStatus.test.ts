import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";

const mockFrom = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

import { reconciliationStatusKey, useReconciliationStatus } from "../useReconciliationStatus";

function makeLineChain(result: { data?: unknown; error?: unknown }) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const chain: Record<string, unknown> = {
    select: (...args: unknown[]) => {
      calls.push({ method: "select", args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      calls.push({ method: "eq", args });
      return chain;
    },
    order: (...args: unknown[]) => {
      calls.push({ method: "order", args });
      return chain;
    },
    limit: (...args: unknown[]) => {
      calls.push({ method: "limit", args });
      return chain;
    },
    maybeSingle: () => Promise.resolve(result),
  };
  return { chain, calls };
}

describe("useReconciliationStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stays idle when neither paymentId nor supplierPaymentId is provided", () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useReconciliationStatus({}), { wrapper: Wrapper });

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("queries by matched_payment_id for CxC payment and maps account details", async () => {
    const lineChain = makeLineChain({
      data: {
        matched_at: "2026-11-10T15:30:00Z",
        bank_accounts: { name: "BBVA Pesos", last4: "9012" },
      },
      error: null,
    });
    mockFrom.mockReturnValue(lineChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useReconciliationStatus({ paymentId: "pay-1" }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(lineChain.calls).toContainEqual({ method: "eq", args: ["matched_payment_id", "pay-1"] });
    expect(lineChain.calls).toContainEqual({ method: "eq", args: ["status", "matched"] });
    expect(result.current.data).toEqual({
      matched_at: "2026-11-10T15:30:00Z",
      bank_account_name: "BBVA Pesos",
      bank_last4: "9012",
    });
  });

  it("queries by matched_supplier_payment_id for CxP payment with default account name", async () => {
    const lineChain = makeLineChain({
      data: {
        matched_at: "2026-11-11T09:00:00Z",
        bank_accounts: null,
      },
      error: null,
    });
    mockFrom.mockReturnValue(lineChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useReconciliationStatus({ supplierPaymentId: "spay-9" }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(lineChain.calls).toContainEqual({
      method: "eq",
      args: ["matched_supplier_payment_id", "spay-9"],
    });
    expect(result.current.data).toEqual({
      matched_at: "2026-11-11T09:00:00Z",
      bank_account_name: "Cuenta",
      bank_last4: null,
    });
  });

  it("returns null when matched_at is absent", async () => {
    const lineChain = makeLineChain({ data: null, error: null });
    mockFrom.mockReturnValue(lineChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useReconciliationStatus({ paymentId: "pay-unmatched" }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("propagates supabase errors", async () => {
    const lineChain = makeLineChain({ data: null, error: new Error("db error") });
    mockFrom.mockReturnValue(lineChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useReconciliationStatus({ paymentId: "pay-err" }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe("db error");
  });

  it("builds distinct query keys for CxC vs CxP", () => {
    const k1 = reconciliationStatusKey({ paymentId: "p-1" });
    const k2 = reconciliationStatusKey({ supplierPaymentId: "p-1" });
    expect(k1).not.toEqual(k2);
  });
});
