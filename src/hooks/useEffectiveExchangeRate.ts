import { QueryClient, QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { toYMD } from "@/lib/format/dateFormats";
import {
  BANXICO_DOF_SERIES_ID,
  callEffectiveExchangeRateRpc,
  type BanxicoSeriesId,
} from "@/lib/fx/exchangeRateRpc";
import { nowMty } from "@/lib/utils";

export const EFFECTIVE_FX_STALE_TIME = 30 * 60 * 1000;

const fallbackQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export interface UseEffectiveExchangeRateParams {
  currency?: string | null;
  date?: string | Date | null;
  seriesId?: BanxicoSeriesId;
  enabled?: boolean;
}

export interface UseEffectiveExchangeRateResult {
  rate: number | null;
  rateDate: string | null;
  seriesId: BanxicoSeriesId;
  isLoading: boolean;
  isError: boolean;
}

function normalizeDateYmd(date: string | Date | null | undefined): string {
  if (date instanceof Date) {
    return Number.isFinite(date.getTime()) ? toYMD(date) : toYMD(nowMty());
  }
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}/.test(date.trim())) {
    return date.trim().slice(0, 10);
  }
  return toYMD(nowMty());
}

/** Formats YYYY-MM-DD as DD/MM/AAAA without timezone shifting. */
export function formatDofRateDate(rateDate: string | null | undefined): string | null {
  if (!rateDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(rateDate.trim());
  if (!match) return null;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function buildForeignRateResult(
  seriesId: BanxicoSeriesId,
  data: { rate: number; rate_date: string } | null | undefined,
  isLoading: boolean,
  isError: boolean,
): UseEffectiveExchangeRateResult {
  const rawRate = data?.rate;
  const validRate =
    typeof rawRate === "number" && Number.isFinite(rawRate) && rawRate > 0 && rawRate !== 1
      ? rawRate
      : null;
  return {
    rate: validRate,
    rateDate: validRate !== null ? (data?.rate_date ?? null) : null,
    seriesId,
    isLoading,
    isError,
  };
}

export function useEffectiveExchangeRate({
  currency,
  date,
  seriesId = BANXICO_DOF_SERIES_ID,
  enabled = true,
}: UseEffectiveExchangeRateParams): UseEffectiveExchangeRateResult {
  const normalizedCurrency = (currency ?? "").trim().toUpperCase();
  const isForeign = Boolean(normalizedCurrency) && normalizedCurrency !== "MXN";
  const effectiveDate = normalizeDateYmd(date);

  const contextClient = useContext(QueryClientContext);
  const query = useQuery(
    {
      queryKey: ["effective-exchange-rate", normalizedCurrency, effectiveDate, seriesId] as const,
      enabled: enabled && isForeign,
      staleTime: EFFECTIVE_FX_STALE_TIME,
      retry: false,
      queryFn: () =>
        callEffectiveExchangeRateRpc({
          p_currency: normalizedCurrency,
          p_date: effectiveDate,
          p_series_id: seriesId,
        }),
    },
    contextClient ? undefined : fallbackQueryClient,
  );

  if (!isForeign) {
    return {
      rate: normalizedCurrency === "MXN" ? 1 : null,
      rateDate: null,
      seriesId,
      isLoading: false,
      isError: false,
    };
  }

  return buildForeignRateResult(seriesId, query.data, query.isLoading, query.isError);
}
