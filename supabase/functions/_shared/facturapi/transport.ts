import {
  Facturapi,
  type FacturapiClient,
  FacturapiError,
  type FacturapiInvoiceResult,
  type FacturapiInvoicesResource,
  type FacturapiSdkClient,
  type FacturapiTransport,
} from "./clientTypes.ts";

/** Crea una instancia del SDK con la API key resuelta. */
export function createFacturapiClient(apiKey: string): FacturapiSdkClient {
  return new Facturapi(apiKey);
}

/**
 * The v6 resource methods supply their own date conversion plan, HTTP method,
 * encoded path and query parameters. Give each call its own resource/transport
 * view so concurrent requests never overwrite a shared signal.
 */
type SignalClient =
  | FacturapiClient
  | {
    invoices:
      & Partial<FacturapiInvoicesResource>
      & { client?: FacturapiTransport };
  };

function invoicesWithSignal(
  client: SignalClient,
  signal?: AbortSignal,
): Partial<FacturapiInvoicesResource> {
  const invoices = client.invoices;
  if (!signal) return invoices;
  signal.throwIfAborted();
  const transport = invoices?.client;
  if (typeof transport?.request !== "function") {
    throw new Error("Facturapi transport does not support AbortSignal");
  }
  const scopedTransport = Object.create(transport);
  scopedTransport.request = (
    path: string,
    options: Record<string, unknown> = {},
  ) => transport.request(path, { ...options, signal });
  const scopedInvoices = Object.create(invoices);
  scopedInvoices.client = scopedTransport;
  return scopedInvoices;
}

/** Create without retrying fiscal writes; preserve the SDK's Date contract. */
export async function createInvoiceWithSignal(
  client: SignalClient,
  payload: Record<string, unknown>,
  opts: { signal?: AbortSignal } = {},
): Promise<FacturapiInvoiceResult> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.create !== "function") {
    throw new Error("Facturapi client does not support invoices.create");
  }
  return await invoices.create(payload);
}

/** Cancel a CFDI with an abortable request and the SDK's query serialization. */
export async function cancelInvoiceWithSignal(
  client: SignalClient,
  invoiceId: string,
  params: Record<string, unknown>,
  opts: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.cancel !== "function") {
    throw new Error("Facturapi client does not support invoices.cancel");
  }
  return await invoices.cancel(invoiceId, params);
}

/** Retrieve a CFDI with an abortable request. */
export async function retrieveInvoiceWithSignal(
  client: SignalClient,
  invoiceId: string,
  opts: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.retrieve !== "function") {
    throw new Error("Facturapi client does not support invoices.retrieve");
  }
  return await invoices.retrieve(invoiceId);
}

/** Download an XML while keeping the transport abortable through body consumption. */
export async function downloadInvoiceXmlWithSignal(
  client: SignalClient,
  invoiceId: string,
  opts: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.downloadXml !== "function") {
    throw new Error("Facturapi client does not support invoices.downloadXml");
  }
  return await invoices.downloadXml(invoiceId);
}

/** Download a PDF while keeping the transport abortable through body consumption. */
export async function downloadInvoicePdfWithSignal(
  client: SignalClient,
  invoiceId: string,
  opts: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.downloadPdf !== "function") {
    throw new Error("Facturapi client does not support invoices.downloadPdf");
  }
  return await invoices.downloadPdf(invoiceId);
}

/** Force the SAT refresh; never substitute a cached retrieve for this PUT. */
export async function updateInvoiceStatusWithSignal(
  client: SignalClient,
  invoiceId: string,
  opts: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const invoices = invoicesWithSignal(client, opts.signal);
  if (typeof invoices.updateStatus !== "function") {
    throw new Error("Facturapi client does not support invoices.updateStatus");
  }
  return await invoices.updateStatus(invoiceId);
}

/**
 * Normaliza errores del SDK a la forma `{ message, code, status, detail }`
 * que las funciones devuelven al cliente.
 */
export function describeFacturapiError(err: unknown): {
  message: string;
  code: string | null;
  status: number;
  detail: string;
} {
  if (err instanceof FacturapiError) {
    const e = err as {
      message?: string;
      code?: string | null;
      status?: number;
      errors?: unknown;
      logId?: unknown;
    };
    return {
      message: e.message ?? "Facturapi error",
      code: e.code ?? null,
      status: e.status ?? 502,
      detail: JSON.stringify({
        code: e.code,
        message: e.message,
        errors: e.errors,
        logId: e.logId,
      }),
    };
  }
  const msg = err instanceof Error ? err.message : String(err);
  return { message: msg, code: null, status: 502, detail: msg };
}

async function asyncIterableToBytes(
  iterable: AsyncIterable<unknown>,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of iterable) {
    const part = await binaryToBytes(chunk);
    chunks.push(part);
    total += part.byteLength;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function numericRecordToBytes(bin: object): Uint8Array | null {
  const numericKeys = Object.keys(bin as Record<string, unknown>);
  if (
    numericKeys.length > 0 &&
    numericKeys.every((k) => /^\d+$/.test(k)) &&
    numericKeys.every((k) =>
      typeof (bin as Record<string, unknown>)[k] === "number"
    )
  ) {
    const rec = bin as Record<string, number>;
    return Uint8Array.from(
      numericKeys.sort((a, b) => Number(a) - Number(b)).map((k) => rec[k]),
    );
  }
  return null;
}

async function directBinaryToBytes(bin: unknown): Promise<Uint8Array | null> {
  if (bin instanceof Uint8Array) return bin;
  if (bin instanceof ArrayBuffer) return new Uint8Array(bin);
  if (bin instanceof Blob) return new Uint8Array(await bin.arrayBuffer());
  if (typeof Response !== "undefined" && bin instanceof Response) {
    return new Uint8Array(await bin.arrayBuffer());
  }
  if (typeof ReadableStream !== "undefined" && bin instanceof ReadableStream) {
    return new Uint8Array(await new Response(bin).arrayBuffer());
  }
  if (typeof bin === "string") return new TextEncoder().encode(bin);
  if (ArrayBuffer.isView(bin as ArrayBufferView)) {
    const v = bin as ArrayBufferView;
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  }
  return null;
}

async function wrappedBinaryToBytes(bin: object): Promise<Uint8Array | null> {
  const maybe = bin as {
    data?: unknown;
    arrayBuffer?: unknown;
    body?: unknown;
    stream?: unknown;
    text?: unknown;
    [Symbol.asyncIterator]?: unknown;
  };
  if (maybe.data !== undefined) {
    if (Array.isArray(maybe.data)) {
      return new Uint8Array(maybe.data as number[]);
    }
    return await binaryToBytes(maybe.data);
  }
  if (typeof maybe.arrayBuffer === "function") {
    const ab = await (maybe as { arrayBuffer: () => Promise<ArrayBuffer> })
      .arrayBuffer();
    return new Uint8Array(ab);
  }
  if (maybe.body != null) return await binaryToBytes(maybe.body);
  if (maybe.stream != null) return await binaryToBytes(maybe.stream);
  if (typeof maybe[Symbol.asyncIterator] === "function") {
    return await asyncIterableToBytes(bin as AsyncIterable<unknown>);
  }
  if (typeof maybe.text === "function") {
    const t = await (maybe as { text: () => Promise<string> }).text();
    return new TextEncoder().encode(t);
  }
  return numericRecordToBytes(bin);
}

/**
 * Convierte el resultado de `client.invoices.downloadXml/Pdf` a Uint8Array.
 */
export async function binaryToBytes(bin: unknown): Promise<Uint8Array> {
  if (bin == null) throw new Error("Empty binary response from Facturapi SDK");
  const direct = await directBinaryToBytes(bin);
  if (direct) return direct;

  if (typeof bin === "object") {
    const wrapped = await wrappedBinaryToBytes(bin);
    if (wrapped) return wrapped;
  }

  const numericKeys = Object.keys(bin as Record<string, unknown>);
  throw new Error(
    `Unsupported binary download type from Facturapi SDK: ${
      Object.prototype.toString.call(bin)
    } keys=[${numericKeys.slice(0, 12).join(",")}]`,
  );
}

export async function binaryToText(bin: unknown): Promise<string> {
  if (bin instanceof Blob) return await bin.text();
  const bytes = await binaryToBytes(bin);
  return new TextDecoder().decode(bytes);
}

function getRetryDelayMs(
  err: unknown,
  attempt: number,
  attempts: number,
  baseDelayMs: number,
): number | null {
  if (attempt === attempts - 1) return null;
  const desc = describeFacturapiError(err);
  const sdkError = err as {
    status?: unknown;
    code?: unknown;
    headers?: Record<string, string>;
  };
  const status = typeof sdkError?.status === "number"
    ? sdkError.status
    : desc.status;
  const isRateLimit = status === 429 &&
    sdkError?.code === "rate_limit_exceeded";
  const retriable = status === 0 ||
    (status >= 500 && status <= 599) || isRateLimit;
  if (!retriable) return null;

  if (isRateLimit) {
    const retryAfter = Number(sdkError?.headers?.["retry-after"]);
    if (!Number.isFinite(retryAfter) || retryAfter > 10) return null;
    return Math.max(0, retryAfter * 1_000);
  }
  return baseDelayMs * Math.pow(3, attempt);
}

/**
 * Usar sólo para lecturas (GET): 5xx/red y 429 con Retry-After breve.
 * Un Retry-After largo se difiere al siguiente ciclo en vez de bloquear el cron.
 */
export async function retryOnFacturapi5xx<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 400;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const delay = getRetryDelayMs(err, i, attempts, baseDelayMs);
      if (delay === null) throw err;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}
