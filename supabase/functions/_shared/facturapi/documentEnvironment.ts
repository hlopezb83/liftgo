import {
  createFacturapiClient,
  describeFacturapiError,
  type FacturapiConfigOutcome,
  type FacturapiMode,
  loadFacturapiConfigOutcome,
  retrieveInvoiceWithSignal,
} from "./client.ts";
import type { SupabaseLike } from "../types.ts";
import {
  assertFiscalRetryContext,
  assertFiscalRetryLease,
  FiscalRetryContextError,
  loadRetryAwareFacturapiConfig,
} from "./retryContext.ts";
import { sdkCallWithTimeout } from "./withTimeout.ts";

const MODES = ["test", "live"] as const;
const LEGACY_LOOKUP_TIMEOUT_MS = 8_000;

export interface FacturapiDocumentIdentity {
  mode: unknown;
  documentId: string;
  providerId: unknown;
  uuid: unknown;
  type: "I" | "E" | "P";
}

type Configured = { ok: true; mode: FacturapiMode; apiKey: string };
type ConfigFailure = Extract<FacturapiConfigOutcome, { ok: false }>;
export type DocumentFacturapiOutcome =
  | Configured
  | ConfigFailure
  | {
    ok: false;
    status: 412 | 503;
    code:
      | "FACTURAPI_DOCUMENT_ENV_UNVERIFIED"
      | "FACTURAPI_DOCUMENT_KEY_MISSING"
      | "FACTURAPI_DOCUMENT_LOOKUP_UNAVAILABLE";
    message: string;
  };

export function isFacturapiMode(value: unknown): value is FacturapiMode {
  return value === "test" || value === "live";
}

const unverified = (): DocumentFacturapiOutcome => ({
  ok: false,
  status: 412,
  code: "FACTURAPI_DOCUMENT_ENV_UNVERIFIED",
  message:
    "No se pudo verificar el ambiente original del CFDI. Revisa el comprobante en Facturapi antes de operar.",
});

const missingKey = (): Extract<DocumentFacturapiOutcome, { ok: false }> => ({
  ok: false,
  status: 412,
  code: "FACTURAPI_DOCUMENT_KEY_MISSING",
  message: "Falta la llave de Facturapi del ambiente original del CFDI.",
});

const unavailable = (): DocumentFacturapiOutcome => ({
  ok: false,
  status: 503,
  code: "FACTURAPI_DOCUMENT_LOOKUP_UNAVAILABLE",
  message:
    "No se pudo consultar el CFDI en Facturapi. Reintenta cuando se restablezca la consulta.",
});

function matchesDocument(
  value: unknown,
  document: FacturapiDocumentIdentity,
  mode: FacturapiMode,
): boolean {
  if (!value || typeof value !== "object") return false;
  const remote = value as Record<string, unknown>;
  if (
    remote.id !== document.providerId ||
    remote.type !== document.type ||
    remote.livemode !== (mode === "live") ||
    !["valid", "canceled", "pending", "failed"].includes(
      String(remote.status),
    ) ||
    (remote.external_id != null && remote.external_id !== document.documentId)
  ) {
    return false;
  }
  if (typeof document.uuid === "string" && document.uuid) {
    return typeof remote.uuid === "string" &&
      remote.uuid.toLowerCase() === document.uuid.toLowerCase();
  }
  // A pending document may have a provider ID but no UUID yet.
  return remote.external_id === document.documentId;
}

type LookupInvoice = (apiKey: string, providerId: string) => Promise<unknown>;

async function retrieveBoundInvoice(
  apiKey: string,
  providerId: string,
): Promise<unknown> {
  const client = createFacturapiClient(apiKey);
  return await sdkCallWithTimeout(
    (signal) => retrieveInvoiceWithSignal(client, providerId, { signal }),
    LEGACY_LOOKUP_TIMEOUT_MS,
  );
}

type Probe =
  | { kind: "match"; config: Configured }
  | { kind: "miss" | "conflict" | "unavailable" };

async function probeDocument(
  config: FacturapiConfigOutcome,
  document: FacturapiDocumentIdentity & { providerId: string },
  lookup: LookupInvoice,
): Promise<Probe> {
  if (!config.ok) return { kind: "unavailable" };
  if (!config.apiKey) return { kind: "miss" };
  const { apiKey, mode } = config;
  try {
    const value = await lookup(apiKey, document.providerId);
    if (value === undefined) return { kind: "miss" };
    return matchesDocument(value, document, mode)
      ? { kind: "match", config: { ok: true, apiKey, mode } }
      : { kind: "conflict" };
  } catch (err) {
    return describeFacturapiError(err).status === 404
      ? { kind: "miss" }
      : { kind: "unavailable" };
  }
}

/**
 * Resolve the bound mode even when company settings changed. Legacy
 * documents can resolve a mode by a unique, exact GET of the known provider
 * ID. Unknown IDs, inconsistent identity or uncertain provider responses stay
 * blocked; this resolver cannot issue or cancel a CFDI.
 */
export function createDocumentFacturapiResolver(
  input: Omit<Parameters<typeof loadFacturapiConfigOutcome>[0], "modeOverride">,
  deps: {
    load?: typeof loadFacturapiConfigOutcome;
    lookup?: LookupInvoice;
  } = {},
): (document: FacturapiDocumentIdentity) => Promise<DocumentFacturapiOutcome> {
  const load = deps.load ?? loadFacturapiConfigOutcome;
  const lookup = deps.lookup ?? retrieveBoundInvoice;
  const configs = new Map<FacturapiMode, Promise<FacturapiConfigOutcome>>();
  const forMode = (mode: FacturapiMode) => {
    const pending = configs.get(mode) ??
      load({ ...input, modeOverride: mode });
    configs.set(mode, pending);
    return pending;
  };
  return async (document) => {
    if (isFacturapiMode(document.mode)) {
      const config = await forMode(document.mode);
      if (!config.ok) return config;
      if (config.apiKey) {
        return { ok: true, apiKey: config.apiKey, mode: config.mode };
      }
      return missingKey();
    }
    const { providerId, mode } = document;
    if (
      mode != null || typeof providerId !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(providerId)
    ) {
      return unverified();
    }
    const probes = await Promise.all(
      MODES.map(async (candidate) =>
        await probeDocument(await forMode(candidate), {
          ...document,
          providerId,
        }, lookup)
      ),
    );
    if (probes.some(({ kind }) => kind === "unavailable")) return unavailable();
    if (probes.some(({ kind }) => kind === "conflict")) return unverified();
    const matches = probes.filter((probe) => probe.kind === "match");
    return matches.length === 1 ? matches[0].config : unverified();
  };
}

/**
 * REP and credit notes issued now belong to the same Facturapi environment
 * as the linked invoice. An already pinned attempt may not switch modes.
 */
export async function resolveRelatedInvoiceFacturapiConfig(
  input: Omit<Parameters<typeof loadFacturapiConfigOutcome>[0], "modeOverride">,
  invoice: Record<string, unknown>,
  invoiceId: unknown,
  attemptMode: unknown,
): Promise<DocumentFacturapiOutcome> {
  if (
    invoice.organization_id !== input.organizationId ||
    typeof invoiceId !== "string" || !invoiceId ||
    typeof invoice.facturapi_invoice_id !== "string" ||
    !invoice.facturapi_invoice_id
  ) {
    return unverified();
  }
  const resolve = createDocumentFacturapiResolver(input);
  const outcome = await resolve({
    mode: invoice.facturapi_env,
    documentId: invoiceId,
    providerId: invoice.facturapi_invoice_id,
    uuid: invoice.cfdi_uuid,
    type: "I",
  });
  if (outcome.ok && attemptMode != null && attemptMode !== outcome.mode) {
    return unverified();
  }
  return outcome;
}

const CLAIM_COLUMNS = {
  invoices: {
    mode: "facturapi_env",
    status: "cfdi_status",
    provider: "facturapi_invoice_id",
    uuid: "cfdi_uuid",
  },
  credit_notes: {
    mode: "facturapi_env",
    status: "cfdi_status",
    provider: "facturapi_invoice_id",
    uuid: "cfdi_uuid",
  },
  payments: {
    mode: "rep_facturapi_env",
    status: "rep_cfdi_status",
    provider: "rep_facturapi_id",
    uuid: "rep_cfdi_uuid",
  },
} as const;

/** Record the intended namespace before dispatching a fiscal write. */
export async function pinFacturapiAttemptMode(input: {
  admin: Pick<SupabaseLike, "from">;
  table: keyof typeof CLAIM_COLUMNS;
  documentId: string;
  organizationId: string;
  previousMode: unknown;
  mode: FacturapiMode;
}): Promise<boolean> {
  const { admin, table, documentId, organizationId, previousMode, mode } =
    input;
  if (previousMode != null) return previousMode === mode;
  const columns = CLAIM_COLUMNS[table];
  const query = admin.from(table).update({ [columns.mode]: mode })
    .eq("id", documentId)
    .eq("organization_id", organizationId)
    .eq(columns.status, "stamping")
    .is(columns.provider, null)
    .is(columns.uuid, null)
    .is(columns.mode, null);
  const { data, error } = await query.select("id").maybeSingle();
  return !error && (data as { id?: unknown } | null)?.id === documentId;
}

type RetryConfig = Parameters<typeof loadRetryAwareFacturapiConfig>[0];

type OperationConfigOutcome =
  | { ok: true; mode: FacturapiMode; apiKey: string | null }
  | Extract<DocumentFacturapiOutcome, { ok: false }>
  | Extract<
    Awaited<ReturnType<typeof loadRetryAwareFacturapiConfig>>,
    { ok: false }
  >;

/** Resolve old and new cancellation attempts without relaxing queue ownership. */
export async function loadDocumentRetryFacturapiConfig(
  input: Omit<RetryConfig, "modeOverride"> & {
    document: FacturapiDocumentIdentity;
    allowTestStub?: boolean;
  },
): Promise<OperationConfigOutcome> {
  const { document, allowTestStub, ...context } = input;
  if (isFacturapiMode(document.mode)) {
    const outcome = await loadRetryAwareFacturapiConfig({
      ...context,
      modeOverride: document.mode,
    });
    if (!outcome.ok) return outcome;
    if (
      outcome.apiKey ||
      (allowTestStub && document.mode === "test" && !document.providerId)
    ) return outcome;
    return missingKey();
  }
  try {
    // Validate the lease before GET, then the fingerprint and lease again
    // against the proven document environment before a mutation.
    await assertFiscalRetryLease(context);
    const resolve = createDocumentFacturapiResolver(context);
    const config = await resolve(document);
    if (!config.ok) return config;
    await assertFiscalRetryContext(context, config);
    return config;
  } catch (err) {
    if (err instanceof FiscalRetryContextError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        message: err.message,
      };
    }
    throw err;
  }
}
