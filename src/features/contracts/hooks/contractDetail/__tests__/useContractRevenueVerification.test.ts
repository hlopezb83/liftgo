import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import type { ContractRevenueBooking } from "../../../lib/contractRevenueVerification";

const mockFrom = vi.fn();
const mockHasQuotedDiscount = vi.fn();
const mockVerifyContractRevenue = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

vi.mock("@/features/quotes", () => ({
  quoteKeys: { all: ["quotes"] },
  hasQuotedDiscount: (...args: unknown[]) => mockHasQuotedDiscount(...args),
}));

vi.mock("../../../lib/contractRevenueVerification", () => ({
  verifyContractRevenue: (...args: unknown[]) => mockVerifyContractRevenue(...args),
}));

import { useContractRevenueVerification } from "../useContractRevenueVerification";

function makeChain(result: { data?: unknown; error?: unknown; count?: number | null }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    limit: () => chain,
    maybeSingle: () => chain,
    returns: () => Promise.resolve(result),
  };
  return chain;
}

const baseBooking = {
  id: "bk-1",
  quote_id: "q-1",
  organization_id: "org-1",
  version: 2,
} as unknown as ContractRevenueBooking;

describe("useContractRevenueVerification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyContractRevenue.mockImplementation((input) => ({ verified: true, input }));
  });

  it("does not query when booking has no quote_id or organization_id", () => {
    const { Wrapper } = createQueryWrapper();
    renderHook(
      () =>
        useContractRevenueVerification(
          { ...baseBooking, quote_id: null } as unknown as ContractRevenueBooking,
          false,
          false,
        ),
      { wrapper: Wrapper },
    );

    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockVerifyContractRevenue).toHaveBeenCalledWith(
      expect.objectContaining({
        isLoading: false,
        isError: false,
        quote: undefined,
      }),
    );
  });

  it("fetches quote without sibling bookings when quote has no discount", async () => {
    mockHasQuotedDiscount.mockReturnValue(false);
    const quoteData = { id: "q-1", organization_id: "org-1" };
    mockFrom.mockReturnValue(makeChain({ data: quoteData, error: null }));

    const { Wrapper } = createQueryWrapper();
    renderHook(() => useContractRevenueVerification(baseBooking, false, false), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(mockVerifyContractRevenue).toHaveBeenLastCalledWith(
        expect.objectContaining({
          quote: quoteData,
          isLoading: false,
          isError: false,
        }),
      );
    });
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith("quotes");
  });

  it("fetches sibling bookings and maps units when quote has a discount", async () => {
    mockHasQuotedDiscount.mockReturnValue(true);
    const quoteData = { id: "q-1", organization_id: "org-1" };
    const siblings = [
      {
        id: "bk-1",
        forklift_id: "fk-1",
        forklifts: { equipment_model_id: "mod-1" },
      },
      {
        id: "bk-2",
        forklift_id: "fk-2",
        forklifts: null,
      },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === "quotes") return makeChain({ data: quoteData, error: null });
      if (table === "bookings") return makeChain({ data: siblings, error: null, count: 2 });
      throw new Error(`Unexpected table: ${table}`);
    });

    const { Wrapper } = createQueryWrapper();
    renderHook(() => useContractRevenueVerification(baseBooking, false, false), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(mockVerifyContractRevenue).toHaveBeenLastCalledWith(
        expect.objectContaining({
          isLoading: false,
          isError: false,
          quote: {
            ...quoteData,
            bookings: siblings,
            units: [
              { id: "fk-1", equipment_model_id: "mod-1" },
              { id: "fk-2", equipment_model_id: undefined },
            ],
          },
        }),
      );
    });
  });

  it("flags isError when sibling count mismatches fetched length", async () => {
    mockHasQuotedDiscount.mockReturnValue(true);
    mockFrom.mockImplementation((table: string) => {
      if (table === "quotes") return makeChain({ data: { id: "q-1" }, error: null });
      if (table === "bookings") {
        return makeChain({ data: [{ id: "bk-1", forklift_id: "fk-1" }], error: null, count: 1005 });
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const { Wrapper } = createQueryWrapper();
    renderHook(() => useContractRevenueVerification(baseBooking, false, false), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(mockVerifyContractRevenue).toHaveBeenLastCalledWith(
        expect.objectContaining({
          isError: true,
          isLoading: false,
        }),
      );
    });
  });
});
