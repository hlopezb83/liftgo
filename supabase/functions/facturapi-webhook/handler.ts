import type { FacturapiMode } from "../_shared/facturapi/client.ts";
import {
  object,
  providerId,
  type WebhookBinding,
  type WebhookEvent,
} from "../_shared/facturapi/reconciliation/bindings.ts";
export type { WebhookEvent } from "../_shared/facturapi/reconciliation/bindings.ts";

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const SIGNATURE_HEADER = "Facturapi-Signature";

export type WebhookClaim = "processed" | "busy" | { token: string };

export interface WebhookDependencies {
  resolveBinding: (
    providerOrganizationId: string,
    mode: FacturapiMode,
  ) => Promise<WebhookBinding | null>;
  verify: (raw: string, signature: string, secret: string) => Promise<boolean>;
  claim: (
    event: WebhookEvent,
    binding: WebhookBinding,
  ) => Promise<WebhookClaim>;
  synchronize: (
    event: WebhookEvent,
    binding: WebhookBinding,
  ) => Promise<"processed" | "ignored">;
  finish: (
    event: WebhookEvent,
    binding: WebhookBinding,
    token: string,
    status: "processed" | "failed",
  ) => Promise<void>;
  capture?: (error: unknown, status?: number, stage?: string) => void;
  suppressStatusCapture?: () => void;
}

class PayloadTooLarge extends Error {}

async function readRawBody(req: Request): Promise<string> {
  const declared = Number(req.headers.get("Content-Length"));
  if (declared > MAX_BODY_BYTES) throw new PayloadTooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  // Retain every byte of a valid UTF-8 JSON request when re-encoded by the SDK.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const parts: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new PayloadTooLarge();
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return parts.join("");
  } catch (err) {
    void reader.cancel().catch(() => {});
    throw err;
  } finally {
    reader.releaseLock();
  }
}

function supportedEventType(type: unknown): type is WebhookEvent["type"] {
  return type === "invoice.status_updated" ||
    type === "invoice.cancellation_status_updated";
}

type EventEnvelope = Record<string, unknown> & {
  organization: string;
  livemode: boolean;
};

function readInvoice(
  dataValue: unknown,
  livemode: boolean,
): Pick<WebhookEvent, "invoiceId" | "invoiceType"> | null {
  const data = object(dataValue);
  if (!data || data.type !== "invoice") return null;
  const invoice = object(data.object);
  if (!invoice || !providerId(invoice.id)) return null;
  if (invoice.livemode !== undefined && invoice.livemode !== livemode) {
    return null;
  }
  const type = invoice.type;
  return {
    invoiceId: invoice.id,
    invoiceType: type === "I" || type === "E" || type === "P" ? type : null,
  };
}

function supportedEvent(
  input: EventEnvelope,
  type: WebhookEvent["type"],
): WebhookEvent | null {
  if (!providerId(input.id)) return null;
  const invoice = readInvoice(input.data, input.livemode);
  if (!invoice) return null;
  return {
    id: input.id,
    type,
    facturapiOrganizationId: input.organization,
    livemode: input.livemode,
    ...invoice,
  };
}

function answer(status: number, code: string, headers?: HeadersInit) {
  return Response.json({ code }, { status, headers });
}

async function readEnvelope(
  request: Request,
): Promise<{ raw: string; envelope: EventEnvelope } | Response> {
  try {
    const raw = await readRawBody(request);
    const parsed = object(JSON.parse(raw));
    if (
      !parsed || !providerId(parsed.organization) ||
      typeof parsed.livemode !== "boolean"
    ) return answer(400, "INVALID_EVENT");
    return {
      raw,
      envelope: {
        ...parsed,
        organization: parsed.organization,
        livemode: parsed.livemode,
      },
    };
  } catch (err) {
    return err instanceof PayloadTooLarge
      ? answer(413, "PAYLOAD_TOO_LARGE")
      : answer(400, "INVALID_EVENT");
  }
}

async function verifiedBinding(
  deps: WebhookDependencies,
  envelope: EventEnvelope,
  raw: string,
  signature: string,
): Promise<WebhookBinding | null> {
  // The unverified envelope only selects a previously configured server binding.
  const mode = envelope.livemode ? "live" : "test";
  const binding = await deps.resolveBinding(envelope.organization, mode);
  if (
    !binding || binding.facturapiOrganizationId !== envelope.organization ||
    binding.mode !== mode
  ) return null;
  return await deps.verify(raw, signature, binding.signingSecret)
    ? binding
    : null;
}

async function processVerifiedEvent(
  deps: WebhookDependencies,
  binding: WebhookBinding,
  envelope: EventEnvelope,
): Promise<Response> {
  if (!supportedEventType(envelope.type)) return answer(200, "EVENT_IGNORED");
  const event = supportedEvent(envelope, envelope.type);
  if (!event) return answer(400, "INVALID_EVENT");

  const claim = await deps.claim(event, binding);
  if (claim === "processed") return answer(200, "DUPLICATE");
  if (claim === "busy") {
    deps.suppressStatusCapture?.();
    return answer(503, "EVENT_BUSY", { "Retry-After": "15" });
  }
  try {
    const outcome = await deps.synchronize(event, binding);
    await deps.finish(event, binding, claim.token, "processed");
    return answer(200, outcome === "processed" ? "PROCESSED" : "EVENT_IGNORED");
  } catch (err) {
    await deps.finish(event, binding, claim.token, "failed").catch(() => {});
    throw err;
  }
}

export async function handleFacturapiWebhook(
  request: Request,
  deps: WebhookDependencies,
): Promise<Response> {
  if (request.method !== "POST") {
    return answer(405, "METHOD_NOT_ALLOWED", { Allow: "POST" });
  }
  const signature = request.headers.get(SIGNATURE_HEADER);
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) {
    return answer(401, "INVALID_SIGNATURE");
  }
  const input = await readEnvelope(request);
  if (input instanceof Response) return input;

  try {
    const binding = await verifiedBinding(
      deps,
      input.envelope,
      input.raw,
      signature,
    );
    if (!binding) return answer(401, "INVALID_SIGNATURE");
    return await processVerifiedEvent(deps, binding, input.envelope);
  } catch (err) {
    deps.capture?.(err, 503, "facturapi_webhook_processing");
    return answer(503, "RETRY_EVENT", { "Retry-After": "15" });
  }
}
