import { handleCors } from "../_shared/cors.ts";
import { authenticateCronRequest } from "../_shared/cronAuth.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { getAdminClient } from "../_shared/supabaseClients.ts";
import {
  BANXICO_DOF_SERIES_ID,
  type BanxicoRateRow,
  fetchBanxicoDofRates,
} from "./banxicoClient.ts";

export interface ExchangeRatesStore {
  from(table: string): {
    upsert(
      rows: Array<BanxicoRateRow & { fetched_at: string }>,
      opts: { onConflict: string },
    ): PromiseLike<{ error: unknown }>;
  };
}

export interface SyncBanxicoFxDeps {
  authenticateCron?: typeof authenticateCronRequest;
  env?: (key: string) => string | undefined;
  fetchRates?: typeof fetchBanxicoDofRates;
  createServiceClient?: () => ExchangeRatesStore;
  now?: () => Date;
  diagnostics?: EdgeDiagnostics;
}

async function persistExchangeRates(
  rows: BanxicoRateRow[],
  deps: SyncBanxicoFxDeps,
): Promise<unknown> {
  if (rows.length === 0) return null;
  const admin = (deps.createServiceClient ?? getAdminClient)();
  const fetchedAt = (deps.now?.() ?? new Date()).toISOString();
  const rowsWithTimestamp = rows.map((row) => ({
    ...row,
    fetched_at: fetchedAt,
  }));
  const { error } = await admin
    .from("exchange_rates")
    .upsert(rowsWithTimestamp, { onConflict: "series_id,rate_date" });
  return error ?? null;
}

export async function handleSyncBanxicoFx(
  req: Request,
  deps: SyncBanxicoFxDeps = {},
): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  const diag = createRequestDiagnostics(deps.diagnostics);

  const auth = await (deps.authenticateCron ?? authenticateCronRequest)(req);
  if (!auth.ok) return jsonError(req, auth.status, auth.error);
  diag.authenticated({ role: auth.via });

  const envGet = deps.env ?? ((key: string) => Deno.env.get(key));
  const token = (envGet("BANXICO_API_TOKEN") ?? "").trim();
  if (!token) {
    diag.capture(
      new Error("BANXICO_API_TOKEN is not configured"),
      503,
      "banxico_missing_token",
    );
    return jsonError(req, 503, "BANXICO_API_TOKEN is not configured");
  }

  try {
    const fetchRates = deps.fetchRates ?? fetchBanxicoDofRates;
    const rows = await diag.withJob(
      { role: auth.via },
      () => fetchRates({ token }),
    );
    const upsertError = await persistExchangeRates(rows, deps);
    if (upsertError) {
      diag.capture(upsertError, 500, "upsert_exchange_rates");
      return jsonError(req, 500, "Failed to persist exchange rates");
    }
    return jsonResponse(req, {
      ok: true,
      series_id: BANXICO_DOF_SERIES_ID,
      synced: rows.length,
      latest: rows.at(-1) ?? null,
    });
  } catch (err) {
    diag.capture(err, 502, "fetch_banxico_fx");
    return jsonError(
      req,
      502,
      err instanceof Error ? err.message : "Failed to fetch Banxico FX",
    );
  }
}
