import { supabase } from "@/integrations/supabase/client";

export const BANXICO_DOF_SERIES_ID = "SF60653" as const;

export type BanxicoSeriesId = typeof BANXICO_DOF_SERIES_ID;

export interface EffectiveExchangeRateRow {
  series_id: string;
  currency: string;
  rate_date: string;
  rate: number;
  source: string;
  fetched_at: string;
}

type ExchangeRateRpcs = {
  get_effective_exchange_rate: {
    p_currency: string;
    p_date?: string;
    p_series_id?: string;
  };
};

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
type UntypedRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult>;

/**
 * Local typed contract for `get_effective_exchange_rate` (migration 0153).
 * Never edit `src/integrations/supabase/types.ts` directly for pending migrations.
 */
export async function callEffectiveExchangeRateRpc(
  args: ExchangeRateRpcs["get_effective_exchange_rate"],
): Promise<EffectiveExchangeRateRow | null> {
  const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;
  const { data, error } = await rpc("get_effective_exchange_rate", args);
  if (error) {
    throw new Error(error.message || "Error al consultar el tipo de cambio Banxico");
  }

  const rows = Array.isArray(data) ? data : data ? [data] : [];
  const first = rows[0] as Record<string, unknown> | undefined;
  if (!first) return null;

  const rate = Number(first.rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate === 1) {
    return null;
  }

  return {
    series_id: String(first.series_id ?? BANXICO_DOF_SERIES_ID),
    currency: String(first.currency ?? args.p_currency).toUpperCase(),
    rate_date: String(first.rate_date ?? ""),
    rate,
    source: String(first.source ?? "banxico"),
    fetched_at: String(first.fetched_at ?? ""),
  };
}
