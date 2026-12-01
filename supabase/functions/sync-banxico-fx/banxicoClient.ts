export const BANXICO_DOF_SERIES_ID = "SF60653";
export const BANXICO_CURRENCY = "USD";
export const BANXICO_SOURCE = "banxico";
const MONTERREY_TZ = "America/Monterrey";
const DEFAULT_LOOKBACK_DAYS = 7;
const DEFAULT_LOOKAHEAD_DAYS = 3;
const DEFAULT_TIMEOUT_MS = 10_000;

export interface BanxicoRateRow {
  series_id: string;
  currency: string;
  rate_date: string;
  rate: number;
  source: string;
}

export function formatMonterreyYmd(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MONTERREY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function lookbackRangeMonterrey(
  now: Date = new Date(),
  lookbackDays: number = DEFAULT_LOOKBACK_DAYS,
  lookaheadDays: number = DEFAULT_LOOKAHEAD_DAYS,
): { startYmd: string; endYmd: string } {
  const todayYmd = formatMonterreyYmd(now);
  const [year, month, day] = todayYmd.split("-").map(Number);
  const startUtc = new Date(Date.UTC(year, month - 1, day));
  startUtc.setUTCDate(startUtc.getUTCDate() - lookbackDays);
  const endUtc = new Date(Date.UTC(year, month - 1, day));
  endUtc.setUTCDate(endUtc.getUTCDate() + lookaheadDays);
  return {
    startYmd: startUtc.toISOString().slice(0, 10),
    endYmd: endUtc.toISOString().slice(0, 10),
  };
}

export function parseBanxicoDate(fecha: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fecha.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parseBanxicoRate(dato: unknown): number | null {
  if (typeof dato !== "string" && typeof dato !== "number") return null;
  const raw = String(dato).trim();
  if (!raw || raw.toUpperCase() === "N/E") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed === 1) return null;
  return parsed;
}

function parseBanxicoDatum(datum: unknown): BanxicoRateRow | null {
  if (!datum || typeof datum !== "object") return null;
  const { fecha, dato } = datum as { fecha?: unknown; dato?: unknown };
  if (typeof fecha !== "string") return null;
  const rateDate = parseBanxicoDate(fecha);
  const rate = parseBanxicoRate(dato);
  if (!rateDate || rate === null) return null;
  return {
    series_id: BANXICO_DOF_SERIES_ID,
    currency: BANXICO_CURRENCY,
    rate_date: rateDate,
    rate,
    source: BANXICO_SOURCE,
  };
}

function parseBanxicoSeriesEntry(item: unknown): BanxicoRateRow[] {
  if (!item || typeof item !== "object") return [];
  const entry = item as { idSerie?: unknown; datos?: unknown };
  if (entry.idSerie !== BANXICO_DOF_SERIES_ID || !Array.isArray(entry.datos)) {
    return [];
  }
  const rows: BanxicoRateRow[] = [];
  for (const datum of entry.datos) {
    const row = parseBanxicoDatum(datum);
    if (row) rows.push(row);
  }
  return rows;
}

export function parseBanxicoSeriesPayload(payload: unknown): BanxicoRateRow[] {
  if (!payload || typeof payload !== "object") return [];
  const bmx = (payload as { bmx?: unknown }).bmx;
  if (!bmx || typeof bmx !== "object") return [];
  const series = (bmx as { series?: unknown }).series;
  if (!Array.isArray(series)) return [];

  return series.flatMap(parseBanxicoSeriesEntry);
}

export interface FetchBanxicoOptions {
  token: string;
  startYmd?: string;
  endYmd?: string;
  now?: Date;
  lookbackDays?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export async function fetchBanxicoDofRates(
  options: FetchBanxicoOptions,
): Promise<BanxicoRateRow[]> {
  const range = lookbackRangeMonterrey(
    options.now,
    options.lookbackDays ?? DEFAULT_LOOKBACK_DAYS,
  );
  const startYmd = options.startYmd ?? range.startYmd;
  const endYmd = options.endYmd ?? range.endYmd;
  const url =
    `https://www.banxico.org.mx/SieAPIRest/service/v1/series/${BANXICO_DOF_SERIES_ID}/datos/${startYmd}/${endYmd}`;

  const fetchImpl = options.fetchFn ?? fetch;
  const res = await fetchImpl(url, {
    method: "GET",
    headers: {
      "Bmx-Token": options.token,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Banxico SIE API returned HTTP ${res.status}`);
  }

  const payload = await res.json();
  return parseBanxicoSeriesPayload(payload);
}
