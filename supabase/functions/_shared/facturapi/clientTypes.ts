// Tipos compartidos del wrapper SDK de Facturapi y resolución de credenciales.
import * as FacturapiPkg from "facturapi";

export type FacturapiMode = "test" | "live";

export interface FacturapiTransport {
  request(path: string, options?: Record<string, unknown>): Promise<unknown>;
}

export interface FacturapiInvoiceResult {
  id: string;
  uuid?: string;
  status?: string;
  folio_number?: number | string | null;
  series?: string | null;
  total?: number;
  [key: string]: unknown;
}

export interface FacturapiInvoiceListResult {
  data: Array<Record<string, unknown>>;
  page?: number;
  total_pages?: number;
  [key: string]: unknown;
}

export interface FacturapiInvoicesResource {
  client?: FacturapiTransport;
  create?(payload: Record<string, unknown>): Promise<FacturapiInvoiceResult>;
  cancel?(invoiceId: string, params: Record<string, unknown>): Promise<unknown>;
  retrieve(invoiceId: string): Promise<unknown>;
  list?(params?: Record<string, unknown>): Promise<FacturapiInvoiceListResult>;
  updateStatus?(invoiceId: string): Promise<unknown>;
  downloadXml(invoiceId: string): Promise<unknown>;
  downloadPdf(invoiceId: string): Promise<unknown>;
}

export interface FacturapiSdkInvoicesResource
  extends FacturapiInvoicesResource {
  client: FacturapiTransport;
  create(payload: Record<string, unknown>): Promise<FacturapiInvoiceResult>;
  cancel(invoiceId: string, params: Record<string, unknown>): Promise<unknown>;
  list(params?: Record<string, unknown>): Promise<FacturapiInvoiceListResult>;
  updateStatus(invoiceId: string): Promise<unknown>;
}

export interface FacturapiWebhooksResource {
  retrieve(id: string, options?: { signal?: AbortSignal }): Promise<unknown>;
  validateSignature(params: Record<string, unknown>): Promise<unknown>;
}

export interface FacturapiClient {
  invoices: FacturapiInvoicesResource;
  webhooks?: FacturapiWebhooksResource;
}

export interface FacturapiSdkClient extends FacturapiClient {
  invoices: FacturapiSdkInvoicesResource;
  webhooks: FacturapiWebhooksResource;
}

export interface SupabaseAdminClient {
  from(table: string): unknown;
  rpc?: (...args: never[]) => unknown;
  storage?: unknown;
}

export type FacturapiConstructor = new (
  apiKey: string,
  options?: Record<string, unknown>,
) => FacturapiSdkClient;

export type FacturapiErrorConstructor = new (
  message?: string,
) => Error & {
  code?: string | null;
  status?: number;
  errors?: unknown;
  logId?: unknown;
};

interface FacturapiModuleShape {
  default?:
    | FacturapiConstructor
    | {
      default?: FacturapiConstructor;
      FacturapiError?: FacturapiErrorConstructor;
    };
  FacturapiError?: FacturapiErrorConstructor;
}

class FallbackFacturapiError extends Error {
  code?: string | null;
  status?: number;
  errors?: unknown;
  logId?: unknown;
}

// El SDK se publica como módulo dual ESM/CJS. La interop de Deno expone la
// clase como `default.default` (CJS) o `default` (ESM), así que resolvemos
// ambos casos de forma defensiva sin usar `any`.
const pkg = FacturapiPkg as unknown as FacturapiModuleShape;
const pkgDefault = pkg.default as
  | (FacturapiConstructor & {
    default?: FacturapiConstructor;
    FacturapiError?: FacturapiErrorConstructor;
  })
  | undefined;

export const Facturapi: FacturapiConstructor =
  (pkgDefault as { default?: FacturapiConstructor } | undefined)?.default ??
    (pkgDefault as FacturapiConstructor) ??
    (pkg as unknown as FacturapiConstructor);

export const FacturapiError: FacturapiErrorConstructor = pkg.FacturapiError ??
  pkgDefault?.FacturapiError ??
  (pkgDefault?.default as
    | { FacturapiError?: FacturapiErrorConstructor }
    | undefined)?.FacturapiError ??
  FallbackFacturapiError;
