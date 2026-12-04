import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: rpcMock },
}));

import {
  BANXICO_DOF_SERIES_ID,
  callEffectiveExchangeRateRpc,
} from "../exchangeRateRpc";

describe("callEffectiveExchangeRateRpc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws when Supabase RPC returns an error", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "DB unavailable" } });

    await expect(
      callEffectiveExchangeRateRpc({ p_currency: "usd", p_date: "2026-12-01" }),
    ).rejects.toThrow("DB unavailable");
  });

  it("throws fallback message when RPC error message is empty", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "" } });

    await expect(
      callEffectiveExchangeRateRpc({ p_currency: "USD" }),
    ).rejects.toThrow("Error al consultar el tipo de cambio Banxico");
  });

  it("returns null for null or empty array data", async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: null });
    expect(await callEffectiveExchangeRateRpc({ p_currency: "USD" })).toBeNull();

    rpcMock.mockResolvedValueOnce({ data: [], error: null });
    expect(await callEffectiveExchangeRateRpc({ p_currency: "USD" })).toBeNull();
  });

  it("returns null for non-finite, non-positive, or placeholder rate 1", async () => {
    for (const rate of [NaN, 0, -18.5, 1, "1", "invalid"]) {
      rpcMock.mockResolvedValueOnce({ data: [{ rate }], error: null });
      expect(await callEffectiveExchangeRateRpc({ p_currency: "USD" })).toBeNull();
    }
  });

  it("normalizes array or single-object responses with defaults and numeric coercion", async () => {
    rpcMock.mockResolvedValueOnce({
      data: [{ rate: "20.125" }],
      error: null,
    });

    const fromArray = await callEffectiveExchangeRateRpc({ p_currency: "usd" });
    expect(fromArray).toEqual({
      series_id: BANXICO_DOF_SERIES_ID,
      currency: "USD",
      rate_date: "",
      rate: 20.125,
      source: "banxico",
      fetched_at: "",
    });

    rpcMock.mockResolvedValueOnce({
      data: {
        series_id: "SF43718",
        currency: "eur",
        rate_date: "2026-12-01",
        rate: 21.45,
        source: "banxico_dof",
        fetched_at: "2026-12-01T18:30:00Z",
      },
      error: null,
    });

    const fromObject = await callEffectiveExchangeRateRpc({ p_currency: "EUR" });
    expect(fromObject).toEqual({
      series_id: "SF43718",
      currency: "EUR",
      rate_date: "2026-12-01",
      rate: 21.45,
      source: "banxico_dof",
      fetched_at: "2026-12-01T18:30:00Z",
    });
  });
});
