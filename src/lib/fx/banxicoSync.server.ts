// Puente del cron administrado hacia la sincronización Banxico existente.
// La lógica (serie SF60653, DOF) vive en la función `sync-banxico-fx`; aquí
// sólo se reenvía la orden para no duplicar el cliente de Banxico.

const SYNC_TIMEOUT_MS = 25_000;

export interface BanxicoSyncEnv {
  SUPABASE_URL?: string | undefined;
  CRON_SECRET?: string | undefined;
  SUPABASE_SERVICE_ROLE_KEY?: string | undefined;
}

export interface BanxicoSyncResult {
  status: number;
  body: {
    ok: boolean;
    series_id?: string;
    synced?: number;
    latest_rate_date?: string | null;
    error?: string;
  };
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

// Nunca se reenvía el cuerpo crudo: sólo campos públicos y acotados.
async function summarizeSyncResponse(response: Response): Promise<BanxicoSyncResult> {
  const payload: unknown = await response.json().catch(() => null);
  const record = asRecord(payload);

  if (!response.ok || record["ok"] !== true) {
    return {
      status: response.status >= 400 ? response.status : 502,
      body: { ok: false, error: "Banxico sync failed" },
    };
  }

  const seriesId = readString(record["series_id"]);
  const synced = record["synced"];
  return {
    status: 200,
    body: {
      ok: true,
      ...(seriesId ? { series_id: seriesId } : {}),
      synced: typeof synced === "number" ? synced : 0,
      latest_rate_date: readString(asRecord(record["latest"])["rate_date"]) ?? null,
    },
  };
}

export async function triggerBanxicoSync(
  env: BanxicoSyncEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<BanxicoSyncResult> {
  const baseUrl = (env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const cronSecret = env.CRON_SECRET ?? "";
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!baseUrl || (!cronSecret && !serviceKey)) {
    return { status: 500, body: { ok: false, error: "Server configuration error" } };
  }

  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cronSecret) headers["x-cron-secret"] = cronSecret;
  else headers["authorization"] = `Bearer ${serviceKey}`;

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/functions/v1/sync-banxico-fx`, {
      method: "POST",
      headers,
      body: "{}",
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    });
  } catch {
    return { status: 502, body: { ok: false, error: "Banxico sync unreachable" } };
  }

  return summarizeSyncResponse(response);
}
