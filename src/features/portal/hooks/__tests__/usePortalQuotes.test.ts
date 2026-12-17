import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { portalQuoteKeys } from "../../lib/queryKeys";

let mockUser: { id: string } | null = { id: "portal-user-1" };
const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockNotifySuccess = vi.fn();
const mockNotifyError = vi.fn();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock("@/lib/query/useVerifiedIdentityScope", () => ({
  useVerifiedIdentityScope: () => (mockUser ? mockUser.id : null),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
}));

import {
  useAcceptPortalQuote,
  usePortalQuote,
  usePortalQuotesPage,
  useRejectPortalQuote,
} from "../usePortalQuotes";

function makeQuotesChain(result: { data?: unknown; error?: unknown; count?: number | null }) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const chain: Record<string, unknown> = {
    select: (...args: unknown[]) => {
      calls.push({ method: "select", args });
      return chain;
    },
    order: (...args: unknown[]) => {
      calls.push({ method: "order", args });
      return chain;
    },
    range: (...args: unknown[]) => {
      calls.push({ method: "range", args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      calls.push({ method: "eq", args });
      return chain;
    },
    maybeSingle: () => chain,
    returns: () => Promise.resolve(result),
  };
  return { chain, calls };
}

describe("usePortalQuotes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: "portal-user-1" };
  });

  it("clamps page and pageSize in usePortalQuotesPage and returns rows with totalCount", async () => {
    const qChain = makeQuotesChain({
      data: [{ id: "q-1", quote_number: "COT-1" }],
      error: null,
      count: 14,
    });
    mockFrom.mockReturnValue(qChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => usePortalQuotesPage(0, 500), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(qChain.calls).toContainEqual({ method: "range", args: [0, 99] });
    expect(result.current.data).toEqual({
      rows: [{ id: "q-1", quote_number: "COT-1" }],
      totalCount: 14,
    });
  });

  it("disables usePortalQuotesPage and usePortalQuote when user is null", () => {
    mockUser = null;
    const { Wrapper } = createQueryWrapper();
    const pageHook = renderHook(() => usePortalQuotesPage(1, 25), { wrapper: Wrapper });
    const detailHook = renderHook(() => usePortalQuote("q-1"), { wrapper: Wrapper });

    expect(pageHook.result.current.fetchStatus).toBe("idle");
    expect(detailHook.result.current.fetchStatus).toBe("idle");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("fetches single quote detail when user and id are present", async () => {
    const quoteId = "00000000-0000-4000-8000-000000000007";
    const qChain = makeQuotesChain({ data: { id: quoteId, quote_number: "COT-7" }, error: null });
    mockFrom.mockReturnValue(qChain.chain);

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => usePortalQuote(quoteId), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ id: quoteId, quote_number: "COT-7" });
  });

  it("calls accept_quote_from_portal and invalidates portalQuoteKeys", async () => {
    mockRpc.mockResolvedValue({ data: { accepted: true }, error: null });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useAcceptPortalQuote(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync("q-10");
    });

    expect(mockRpc).toHaveBeenCalledWith("accept_quote_from_portal", {
      p_quote_id: "q-10",
      p_ip: undefined,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: portalQuoteKeys.all });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Cotización aceptada");
  });

  it("calls reject_quote_from_portal and invalidates portalQuoteKeys", async () => {
    mockRpc.mockResolvedValue({ data: { rejected: true }, error: null });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useRejectPortalQuote(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ quoteId: "q-11", reason: "Precio alto" });
    });

    expect(mockRpc).toHaveBeenCalledWith("reject_quote_from_portal", {
      p_quote_id: "q-11",
      p_reason: "Precio alto",
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: portalQuoteKeys.all });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Cotización rechazada");
  });
});
