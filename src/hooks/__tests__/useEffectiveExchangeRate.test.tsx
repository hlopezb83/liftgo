import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatDofRateDate, useEffectiveExchangeRate } from "../useEffectiveExchangeRate";

const rpcMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useEffectiveExchangeRate", () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it("no consulta el RPC para MXN y devuelve rate 1", () => {
    const { result } = renderHook(
      () => useEffectiveExchangeRate({ currency: "MXN", date: "2026-12-01" }),
      { wrapper: makeWrapper() },
    );

    expect(rpcMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({
      rate: 1,
      rateDate: null,
      seriesId: "SF60653",
      isLoading: false,
      isError: false,
    });
  });

  it("consulta get_effective_exchange_rate con SF60653 para USD", async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          series_id: "SF60653",
          currency: "USD",
          rate_date: "2026-12-01",
          rate: "20.1450",
          source: "banxico",
          fetched_at: "2026-12-01T12:00:00Z",
        },
      ],
      error: null,
    });

    const { result } = renderHook(
      () => useEffectiveExchangeRate({ currency: "USD", date: "2026-12-01" }),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(rpcMock).toHaveBeenCalledWith("get_effective_exchange_rate", {
      p_currency: "USD",
      p_date: "2026-12-01",
      p_series_id: "SF60653",
    });
    expect(result.current).toEqual({
      rate: 20.145,
      rateDate: "2026-12-01",
      seriesId: "SF60653",
      isLoading: false,
      isError: false,
    });
  });

  it.each([1, 0, -5])("nunca devuelve %s para USD", async (badRate) => {
    rpcMock.mockResolvedValue({
      data: [
        {
          series_id: "SF60653",
          currency: "USD",
          rate_date: "2026-12-01",
          rate: badRate,
          source: "banxico",
          fetched_at: "2026-12-01T12:00:00Z",
        },
      ],
      error: null,
    });

    const { result } = renderHook(
      () => useEffectiveExchangeRate({ currency: "USD", date: "2026-12-01" }),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rate).toBeNull();
    expect(result.current.rateDate).toBeNull();
  });

  it("expone isError cuando el RPC falla", async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: "DB error" },
    });

    const { result } = renderHook(
      () => useEffectiveExchangeRate({ currency: "USD", date: "2026-12-01" }),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rate).toBeNull();
  });

  it("formatea rateDate YYYY-MM-DD como DD/MM/AAAA", () => {
    expect(formatDofRateDate("2026-12-01")).toBe("01/12/2026");
    expect(formatDofRateDate(null)).toBeNull();
  });
});
