import { handleCors } from "../_shared/cors.ts";
import { authenticateCronRequest } from "../_shared/cronAuth.ts";
import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  withVerifiedEdgeJob,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { getAdminClient } from "../_shared/supabaseClients.ts";
import {
  BANXICO_DOF_SERIES_ID,
  fetchBanxicoDofRates,
} from "./banxicoClient.ts";

async function handleRequest(req: Request): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const auth = await authenticateCronRequest(req);
  if (!auth.ok) {
    return jsonError(req, auth.status, auth.error);
  }

  setVerifiedEdgeIdentity({
    actorId: `cron:${auth.via}`,
    role: auth.via,
  });

  const token = (Deno.env.get("BANXICO_API_TOKEN") ?? "").trim();
  if (!token) {
    return jsonError(req, 503, "BANXICO_API_TOKEN is not configured");
  }

  try {
    const rows = await withVerifiedEdgeJob(
      { jobName: "sync-banxico-fx", seriesId: BANXICO_DOF_SERIES_ID },
      () => fetchBanxicoDofRates({ token }),
    );

    if (rows.length > 0) {
      const admin = getAdminClient();
      const fetchedAt = new Date().toISOString();
      const rowsWithTimestamp = rows.map((row) => ({
        ...row,
        fetched_at: fetchedAt,
      }));
      const { error } = await admin
        .from("exchange_rates")
        .upsert(rowsWithTimestamp, { onConflict: "series_id,rate_date" });
      if (error) {
        captureEdgeError(error, {
          statusCode: 500,
          context: { step: "upsert_exchange_rates", count: rows.length },
        });
        return jsonError(req, 500, "Failed to persist exchange rates");
      }
    }

    return jsonResponse(req, {
      ok: true,
      series_id: BANXICO_DOF_SERIES_ID,
      synced: rows.length,
      latest: rows.at(-1) ?? null,
    });
  } catch (err) {
    captureEdgeError(err, {
      statusCode: 502,
      context: { step: "fetch_banxico_fx", seriesId: BANXICO_DOF_SERIES_ID },
    });
    return jsonError(
      req,
      502,
      err instanceof Error ? err.message : "Failed to fetch Banxico FX",
    );
  }
}

Deno.serve(wrapEdgeFunction("sync-banxico-fx", handleRequest));
