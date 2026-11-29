import {
  cancelledDocumentPatch,
  type PacCancellationState,
} from "../_shared/facturapi/cancellationResult.ts";
import {
  createFacturapiClient,
  type FacturapiClient,
  getFacturapiConfigForOrganization,
  retrieveInvoiceWithSignal,
} from "../_shared/facturapi/client.ts";
import { sdkCallWithTimeout } from "../_shared/facturapi/withTimeout.ts";
import type { getAdminClient } from "../_shared/supabaseClients.ts";
import { isUUID } from "../_shared/validate.ts";
import type { DocumentRow } from "../reconcile-stamping-invoices/processorTypes.ts";
import { object, type WebhookScope } from "./bindings.ts";
import type { WebhookEvent } from "./handler.ts";

const GET_TIMEOUT_MS = 8_000;

export const documents = {
  I: {
    table: "invoices",
    kind: "invoice",
    reference: "facturapi_invoice_id",
    status: "cfdi_status",
    cancellation: "cancellation_status",
    uuid: "cfdi_uuid",
    mode: "facturapi_env",
    columns:
      "id, organization_id, facturapi_invoice_id, facturapi_env, cfdi_status, cancellation_status, cfdi_uuid, updated_at, serie, folio, stamping_attempts",
  },
  E: {
    table: "credit_notes",
    kind: "credit_note",
    reference: "facturapi_invoice_id",
    status: "cfdi_status",
    cancellation: "cancellation_status",
    uuid: "cfdi_uuid",
    mode: "facturapi_env",
    columns:
      "id, organization_id, facturapi_invoice_id, facturapi_env, cfdi_status, cancellation_status, cfdi_uuid, updated_at, lookup_attempts, stamping_attempts",
  },
  P: {
    table: "payments",
    kind: "rep",
    reference: "rep_facturapi_id",
    status: "rep_cfdi_status",
    cancellation: "rep_cancellation_status",
    uuid: "rep_cfdi_uuid",
    mode: "rep_facturapi_env",
    columns:
      "id, organization_id, invoice_id, rep_facturapi_id, rep_facturapi_env, rep_cfdi_status, rep_cancellation_status, rep_cfdi_uuid, updated_at, rep_stamping_started_at, rep_lookup_attempts, rep_stamping_attempts, rep_number, rep_folio",
  },
} as const;

export type InvoiceType = keyof typeof documents;
type DocumentTarget = typeof documents[InvoiceType];
export type RoutedEvent = WebhookEvent & { invoiceType: InvoiceType };
export type Admin = ReturnType<typeof getAdminClient>;
export type EnvReader = (key: string) => string | undefined;

export async function getWebhookClient(
  admin: Admin,
  env: EnvReader,
  binding: WebhookScope,
): Promise<FacturapiClient> {
  const config = await getFacturapiConfigForOrganization({
    admin,
    env,
    organizationId: binding.organizationId,
    modeOverride: binding.mode,
  });
  if (!config.apiKey || config.mode !== binding.mode) {
    throw new Error("Webhook tenant has no key for the configured mode");
  }
  return createFacturapiClient(config.apiKey);
}

export async function findScopedDocument(
  admin: Admin,
  event: RoutedEvent,
  binding: WebhookScope,
): Promise<DocumentRow | null> {
  const target = documents[event.invoiceType];
  const result = await admin.from(target.table)
    .select(target.columns)
    .eq("organization_id", binding.organizationId)
    .eq(target.reference, event.invoiceId)
    .maybeSingle();
  if (result.error) throw new Error("Invoice lookup failed");
  return object(result.data);
}

export function hasOtherMode(
  row: DocumentRow,
  target: DocumentTarget,
  binding: WebhookScope,
): boolean {
  return row[target.mode] != null && row[target.mode] !== binding.mode;
}

export async function retrieveScopedInvoice(
  client: FacturapiClient,
  invoiceId: string,
  binding: WebhookScope,
): Promise<Record<string, unknown>> {
  const current = object(
    await sdkCallWithTimeout(
      (signal) => retrieveInvoiceWithSignal(client, invoiceId, { signal }),
      GET_TIMEOUT_MS,
    ),
  );
  if (
    !current || current.id !== invoiceId ||
    current.livemode !== (binding.mode === "live")
  ) {
    throw new Error("Facturapi invoice differs from the configured scope");
  }
  return current;
}

export function assertLinkedIdentity(
  row: DocumentRow,
  target: DocumentTarget,
  current: Record<string, unknown>,
) {
  const localUuid = row[target.uuid];
  const remoteUuid = current.uuid;
  const matchingUuid = isUUID(localUuid) && isUUID(remoteUuid) &&
    localUuid.toLowerCase() === remoteUuid.toLowerCase();
  if (
    (isUUID(localUuid) && isUUID(remoteUuid) && !matchingUuid) ||
    (current.external_id != null && current.external_id !== row.id &&
      !matchingUuid)
  ) throw new Error("Facturapi invoice differs from the linked document");
}

export async function retrieveCurrentDocument(
  client: FacturapiClient,
  type: InvoiceType,
  row: DocumentRow,
  invoiceId: string,
  binding: WebhookScope,
): Promise<Record<string, unknown>> {
  const current = await retrieveScopedInvoice(client, invoiceId, binding);
  if (current.type !== type) throw new Error("Facturapi document type differs");
  assertLinkedIdentity(row, documents[type], current);
  return current;
}

export async function applyCancelState(
  admin: Admin,
  target: DocumentTarget,
  row: DocumentRow,
  current: Record<string, unknown>,
  state: PacCancellationState,
): Promise<"processed" | "ignored"> {
  const prior = row[target.cancellation];
  if (state === "none" || (prior === "accepted" && state !== "accepted")) {
    return "ignored";
  }
  if (
    (state === prior &&
      (state !== "accepted" || row[target.status] === "cancelled")) ||
    (row[target.status] === "cancelled" && state !== "accepted")
  ) {
    return "ignored";
  }
  const patch: Record<string, unknown> = { [target.cancellation]: state };
  if (state === "accepted") {
    const uuid = current.uuid ?? row[target.uuid];
    if (!isUUID(uuid)) throw new Error("Canceled CFDI has no verified UUID");
    Object.assign(patch, cancelledDocumentPatch(target.kind), {
      [target.uuid]: uuid,
    });
  }

  // A lookup can finish after another event or cron has updated this document.
  // Ignore nothing on a lost comparison: ask for a retry against fresh state.
  if (typeof row.updated_at !== "string") {
    throw new Error("Document has no comparison timestamp");
  }
  const updated = await admin.from(target.table).update(patch)
    .eq("id", row.id)
    .eq("organization_id", row.organization_id)
    .eq(target.reference, current.id)
    .eq("updated_at", row.updated_at)
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) {
    throw new Error("Cancel transition could not be committed");
  }
  return "processed";
}
