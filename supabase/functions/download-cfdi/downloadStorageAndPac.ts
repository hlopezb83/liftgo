import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { retryOnFacturapi5xx } from "../_shared/facturapi/client.ts";
import {
  createDocumentFacturapiResolver,
  type FacturapiDocumentIdentity,
} from "../_shared/facturapi/documentEnvironment.ts";
import {
  FacturapiTimeoutError,
  fetchWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import { jsonError } from "../_shared/http.ts";
import type {
  BaseFormat,
  DownloadCfdiDeps,
  DownloadSupabaseLike,
} from "./downloadAuthAndAccess.ts";

const BUCKET = "cfdi-files";
const FACTURAPI_BASE = "https://www.facturapi.io/v2";

export type FacturapiFetch =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; status: number; detail: string };

export type KeyResult =
  | { ok: true; apiKey: string }
  | { ok: false; response: Response };

async function fetchFacturapiBinary(
  apiKey: string,
  path: string,
  fetchImpl: typeof fetch,
): Promise<FacturapiFetch> {
  try {
    const bytes = await retryOnFacturapi5xx(async () => {
      const r = await fetchWithTimeout(
        `${FACTURAPI_BASE}${path}`,
        { headers: { Authorization: `Bearer ${apiKey}` } },
        undefined,
        fetchImpl,
      );
      if (!r.ok) {
        const text = await r.text().catch(() => "");
        const err = new Error(`Facturapi ${r.status}`) as Error & {
          status?: number;
          detail?: string;
        };
        err.status = r.status;
        err.detail = text;
        throw err;
      }
      return new Uint8Array(await r.arrayBuffer());
    });
    return { ok: true, bytes };
  } catch (err) {
    if (err instanceof FacturapiTimeoutError) {
      console.error("[download-cfdi] Facturapi timeout", {
        path,
        timeoutMs: err.timeoutMs,
      });
      return { ok: false, status: 504, detail: err.message };
    }
    const e = err as { status?: number; detail?: string; message?: string };
    console.error("[download-cfdi] Facturapi failed", {
      path,
      status: e.status ?? 500,
    });
    return {
      ok: false,
      status: e.status ?? 500,
      detail: e.detail ?? e.message ?? "unknown",
    };
  }
}

export function fetchFromFacturapi(
  apiKey: string,
  facturapiId: string,
  format: BaseFormat,
  fetchImpl: typeof fetch,
): Promise<FacturapiFetch> {
  return fetchFacturapiBinary(
    apiKey,
    `/invoices/${facturapiId}/${format}`,
    fetchImpl,
  );
}

export function fetchAcuseFromFacturapi(
  apiKey: string,
  facturapiId: string,
  format: BaseFormat,
  fetchImpl: typeof fetch,
): Promise<FacturapiFetch> {
  return fetchFacturapiBinary(
    apiKey,
    `/invoices/${facturapiId}/cancellation_receipt/${format}`,
    fetchImpl,
  );
}

export async function loadFacturapiKey(
  req: Request,
  supabase: DownloadSupabaseLike,
  deps: DownloadCfdiDeps,
  organizationId: string,
  document: FacturapiDocumentIdentity,
): Promise<KeyResult> {
  const resolve = createDocumentFacturapiResolver({
    admin: supabase,
    env: deps.env,
    organizationId,
  }, {
    lookup: async (apiKey, providerId) => {
      const response = await fetchWithTimeout(
        `${FACTURAPI_BASE}/invoices/${encodeURIComponent(providerId)}`,
        { headers: { Authorization: `Bearer ${apiKey}` } },
        8_000,
        deps.fetchImpl,
      );
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error("Facturapi document lookup failed");
      return await response.json();
    },
  });
  const outcome = await resolve(document);
  return outcome.ok ? outcome : {
    ok: false,
    response: jsonError(req, outcome.status, outcome.message, {
      code: outcome.code,
    }),
  };
}

export function attachmentResponse(
  req: Request,
  body: BodyInit | Uint8Array,
  contentType: string,
  filename: string,
): Response {
  const headers = new Headers(getCorsHeaders(req));
  headers.set("Content-Type", contentType);
  const safeFilename = filename.replace(/[^A-Za-z0-9._-]/g, "_");
  headers.set("Content-Disposition", `attachment; filename="${safeFilename}"`);
  return new Response(body as BodyInit, { headers });
}

type DownloadDiag = ReturnType<typeof createRequestDiagnostics>;

export async function tryStorageDownload(
  supabase: DownloadSupabaseLike,
  path: string | null,
  diag?: DownloadDiag,
): Promise<Blob | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) diag?.capture(error, 500, "download_cfdi_storage");
  return data ?? null;
}

export async function persistDownload(params: {
  supabase: DownloadSupabaseLike;
  newPath: string;
  bytes: Uint8Array;
  contentType: string;
  table: "invoices" | "payments" | "credit_notes";
  updates: Record<string, unknown>;
  matchColumn: string;
  matchValue: string;
  diag?: DownloadDiag;
}): Promise<boolean> {
  const {
    supabase,
    newPath,
    bytes,
    contentType,
    table,
    updates,
    matchColumn,
    matchValue,
    diag,
  } = params;
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(newPath, bytes, { contentType, upsert: true });
  if (upErr) {
    diag?.capture(upErr, 500, "download_cfdi_storage");
    console.error("Storage upload failed:", upErr);
    return false;
  }
  const { error: updErr } = await supabase
    .from(table)
    .update(updates)
    .eq(matchColumn, matchValue);
  if (updErr) {
    diag?.capture(updErr, 500, "download_cfdi_persist");
    console.error(
      "download-cfdi: update de metadatos falló tras el upload:",
      updErr,
    );
    return false;
  }
  return true;
}

export async function clearXmlPendingFlag(
  supabase: DownloadSupabaseLike,
  invoiceId: string,
  diag?: DownloadDiag,
): Promise<void> {
  const { error } = await supabase
    .from("invoices")
    .update({ cfdi_xml_pending: false })
    .eq("id", invoiceId);
  if (error) {
    diag?.capture(error, 500, "download_cfdi_persist");
    console.error("download-cfdi: no se pudo limpiar cfdi_xml_pending:", error);
  }
}

export function facturapiErrorResponse(
  req: Request,
  res: Extract<FacturapiFetch, { ok: false }>,
  notFoundMsg?: string,
  diag?: DownloadDiag,
): Response {
  const msg = res.status >= 500
    ? "Facturapi está experimentando problemas. Intenta de nuevo en unos segundos."
    : res.status === 404 && notFoundMsg
    ? notFoundMsg
    : `Facturapi error: ${res.status}`;
  diag?.capture(
    new Error("Facturapi download failed"),
    502,
    "download_cfdi_pac",
  );
  console.error(
    "download-cfdi: facturapi error detail:",
    res.detail.slice(0, 500),
  );
  return jsonError(req, 502, msg);
}
