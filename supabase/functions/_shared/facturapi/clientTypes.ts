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

export interface FacturapiInvoicesResource {
  client?: FacturapiTransport;
  create(payload: Record<string, unknown>): Promise<FacturapiInvoiceResult>;
  cancel(invoiceId: string, params: Record<string, unknown>): Promise<unknown>;
  retrieve(invoiceId: string): Promise<unknown>;
  list(params?: Record<string, unknown>): Promise<unknown>;
  updateStatus(invoiceId: string): Promise<unknown>;
  downloadXml(invoiceId: string): Promise<unknown>;
  downloadPdf(invoiceId: string): Promise<unknown>;
}

export interface FacturapiWebhooksResource {
  retrieve(id: string, options?: { signal?: AbortSignal }): Promise<unknown>;
  validateSignature(params: Record<string, unknown>): Promise<unknown>;
}

export interface FacturapiClient {
  invoices: FacturapiInvoicesResource;
  webhooks: FacturapiWebhooksResource;
}

export interface SupabaseQueryResult<T = Record<string, unknown>> {
  data: T | null;
  error: unknown;
}

export interface SupabaseFilterBuilder {
  eq(column: string, value: string): SupabaseFilterBuilder;
  neq(column: string, value: string): SupabaseFilterBuilder;
  limit(
    count: number,
  ): PromiseLike<SupabaseQueryResult<Array<Record<string, unknown>>>>;
  maybeSingle(): PromiseLike<SupabaseQueryResult<Record<string, unknown>>>;
}

export interface SupabaseAdminClient {
  from(table: string): {
    select(columns: string): SupabaseFilterBuilder;
  };
}

export type FacturapiConstructor = new (
  apiKey: string,
  options?: Record<string, unknown>,
) => FacturapiClient;

export type FacturapiErrorConstructor = new (
  ...args: unknown[]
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
  class FacturapiError extends Error {};
