import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFrom = vi.fn();
const mockCallRpc = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

vi.mock("@/lib/rpc", () => ({
  callRpc: (...args: unknown[]) => mockCallRpc(...args),
}));

import { portalQueries } from "../portalQueries";

function makeQuotesChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    maybeSingle: () => chain,
    returns: () => Promise.resolve(result),
  };
  return chain;
}

describe("portalQueries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches portal quotes list and returns empty array on null data", async () => {
    mockFrom.mockReturnValueOnce(makeQuotesChain({ data: [{ id: "q-1" }], error: null }));
    const qc = new QueryClient();
    const rows = await qc.fetchQuery(portalQueries.quotes.list());
    expect(rows).toEqual([{ id: "q-1" }]);

    mockFrom.mockReturnValueOnce(makeQuotesChain({ data: null, error: null }));
    const qc2 = new QueryClient();
    const emptyRows = await qc2.fetchQuery(portalQueries.quotes.list());
    expect(emptyRows).toEqual([]);
  });

  it("fetches portal quote detail and propagates errors", async () => {
    mockFrom.mockReturnValueOnce(makeQuotesChain({ data: { id: "q-2" }, error: null }));
    const qc = new QueryClient();
    const detail = await qc.fetchQuery(portalQueries.quotes.detail("q-2"));
    expect(detail).toEqual({ id: "q-2" });

    mockFrom.mockReturnValueOnce(
      makeQuotesChain({ data: null, error: new Error("quote detail failed") }),
    );
    const qc2 = new QueryClient();
    await expect(qc2.fetchQuery(portalQueries.quotes.detail("q-2"))).rejects.toThrow(
      "quote detail failed",
    );
  });

  it("returns first collection account from RPC or null when empty", async () => {
    mockCallRpc.mockResolvedValueOnce([{ bank_name: "BBVA", clabe: "0123" }]);
    const qc = new QueryClient();
    const acct = await qc.fetchQuery(portalQueries.collectionAccount.list());
    expect(mockCallRpc).toHaveBeenCalledWith("get_portal_collection_account");
    expect(acct).toEqual({ bank_name: "BBVA", clabe: "0123" });

    mockCallRpc.mockResolvedValueOnce(null);
    const qc2 = new QueryClient();
    const none = await qc2.fetchQuery(portalQueries.collectionAccount.list());
    expect(none).toBeNull();
  });
});
