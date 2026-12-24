import { resolveServerDsn } from "./serverSentry.server";

export const SENTRY_TUNNEL_PATH = "/api/sentry-tunnel";
export const SENTRY_TUNNEL_MAX_BYTES = 256 * 1024;
const MAX_HEADER_BYTES = 8 * 1024;
const SENTRY_RATE_LIMIT_HEADERS = ["retry-after", "x-sentry-rate-limits"] as const;

interface ParsedDsn {
  origin: string;
  projectId: string;
}

export function parseAllowedSentryDsn(rawDsn: string | undefined): ParsedDsn | null {
  if (!rawDsn) return null;
  try {
    const url = new URL(rawDsn);
    if (url.protocol !== "https:") return null;
    const projectId = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (!projectId || !/^\d{1,32}$/.test(projectId)) return null;
    return { origin: url.origin, projectId };
  } catch {
    return null;
  }
}

export function resolveAllowedServerDsn(env: unknown): string {
  const bindings = env && typeof env === "object" ? (env as Record<string, unknown>) : {};
  return resolveServerDsn(bindings);
}

function readEnvelopeHeaderDsn(body: Uint8Array): string | null {
  const limit = Math.min(body.byteLength, MAX_HEADER_BYTES);
  let newlineIndex = body.indexOf(10);
  if (newlineIndex === -1) newlineIndex = body.byteLength;
  if (newlineIndex === 0 || newlineIndex > limit) return null;
  try {
    const headerText = new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, newlineIndex));
    const parsed = JSON.parse(headerText) as { dsn?: unknown };
    return typeof parsed?.dsn === "string" ? parsed.dsn : null;
  } catch {
    return null;
  }
}

async function readValidatedEnvelopeBody(request: Request): Promise<Uint8Array | Response> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const length = Number(declaredLength);
    if (!Number.isFinite(length) || length < 0) return new Response(null, { status: 400 });
    if (length > SENTRY_TUNNEL_MAX_BYTES) return new Response(null, { status: 413 });
  }
  if (!request.body) return new Response(null, { status: 400 });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > SENTRY_TUNNEL_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }
  if (totalBytes === 0) return new Response(null, { status: 400 });
  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Túnel anti-adblocker endurecido contra SSRF para sobres de Sentry del navegador.
 * Sólo acepta POST <= 256 KiB cuyo sobre apunte exactamente al host y projectId
 * del DSN permitido, sin reenviar cookies ni cabeceras del cliente.
 */
export async function handleSentryTunnel(
  request: Request,
  allowedDsn: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }
  const allowed = parseAllowedSentryDsn(allowedDsn);
  if (!allowed) return new Response(null, { status: 503 });

  const body = await readValidatedEnvelopeBody(request);
  if (body instanceof Response) return body;

  const envelopeDsn = parseAllowedSentryDsn(readEnvelopeHeaderDsn(body) ?? undefined);
  if (!envelopeDsn) return new Response(null, { status: 400 });
  if (envelopeDsn.origin !== allowed.origin || envelopeDsn.projectId !== allowed.projectId) {
    return new Response(null, { status: 403 });
  }

  const upstreamUrl = `${allowed.origin}/api/${allowed.projectId}/envelope/`;
  try {
    const upstream = await fetchImpl(upstreamUrl, {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body: body as unknown as BodyInit,
      signal: AbortSignal.timeout(5_000),
    });
    const headers = new Headers();
    for (const name of SENTRY_RATE_LIMIT_HEADERS) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    return new Response(null, { status: upstream.status, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
