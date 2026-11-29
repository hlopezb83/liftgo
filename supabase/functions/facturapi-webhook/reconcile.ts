import { readPacCancellationState } from "../_shared/facturapi/cancellationResult.ts";
import type { FacturapiClient } from "../_shared/facturapi/client.ts";
import { isUUID } from "../_shared/validate.ts";
import { processCreditNotes } from "../_shared/facturapi/reconciliation/creditNoteProcessor.ts";
import { processInvoices } from "../_shared/facturapi/reconciliation/invoiceProcessor.ts";
import { processPaymentComplements } from "../_shared/facturapi/reconciliation/paymentProcessor.ts";
import type {
  DocumentRow,
  ProcessorContext,
  StuckInvoice,
} from "../_shared/facturapi/reconciliation/processorTypes.ts";
import {
  object,
  type WebhookEvent,
  type WebhookScope,
} from "../_shared/facturapi/reconciliation/bindings.ts";
import {
  type Admin,
  applyCancelState,
  assertLinkedIdentity,
  documents,
  type EnvReader,
  findScopedDocument,
  getWebhookClient,
  hasOtherMode,
  retrieveScopedInvoice,
  type RoutedEvent,
} from "../_shared/facturapi/reconciliation/document.ts";

async function recoverStagedReference(
  admin: Admin,
  event: RoutedEvent,
  binding: WebhookScope,
  current: Record<string, unknown>,
): Promise<DocumentRow | null> {
  if (
    event.type !== "invoice.status_updated" || !isUUID(current.external_id) ||
    (current.status !== "pending" && current.status !== "valid" &&
      current.status !== "failed" &&
      readPacCancellationState(current) !== "accepted")
  ) return null;
  const target = documents[event.invoiceType];
  const filters = {
    id: current.external_id,
    organization_id: binding.organizationId,
    [target.mode]: binding.mode,
    [target.status]: "stamping",
  };
  const candidate = await admin.from(target.table).select(target.columns)
    .match(filters).is(target.reference, null).maybeSingle();
  if (candidate.error) throw new Error("Unlinked document lookup failed");
  const row = object(candidate.data);
  if (!row) return null;
  assertLinkedIdentity(row, target, current);
  if (typeof row.updated_at !== "string") {
    throw new Error("Document has no comparison timestamp");
  }

  const linked = await admin.from(target.table)
    .update({ [target.reference]: event.invoiceId })
    .match(filters).is(target.reference, null).eq("updated_at", row.updated_at)
    .select(target.columns).maybeSingle();
  const linkedRow = object(linked.data);
  if (linked.error || !linkedRow) {
    throw new Error("Document provider reference changed");
  }
  return linkedRow;
}

const settledStampResults = new Set([
  "reconciled",
  "pac_pending",
  "pac_failed_manual_review",
  "pac_canceled",

  "stamped_xml_pending_manual",
  "nc_reconciled",
  "nc_pac_pending",
  "nc_pac_failed_manual_review",
  "nc_pac_canceled",
  "nc_stamped_xml_pending_manual",
  "rep_reconciled",
  "rep_pac_pending",
  "rep_pac_failed_manual_review",
  "rep_pac_canceled",
  "rep_stamped_xml_pending_manual",
]);

async function reconcileStamp(
  admin: Admin,
  client: FacturapiClient,
  event: RoutedEvent,
  binding: WebhookScope,
  row: DocumentRow,
): Promise<"processed"> {
  const context: ProcessorContext = {
    admin,
    client,
    organizationId: binding.organizationId,
    mode: binding.mode,
    outOfBudget: () => false,
    results: [],
  };
  switch (event.invoiceType) {
    case "I": {
      await processInvoices(context, [row as unknown as StuckInvoice]);
      if (
        context.results.some(({ status }) => status === "recovered_from_pac")
      ) {
        // The cron's first pass records the PAC IDs. A webhook can also run
        // the normal archive pass now, with a new row token and provider check.
        const updated = await findScopedDocument(admin, event, binding);
        if (!updated || hasOtherMode(updated, documents.I, binding)) {
          throw new Error("Recovered invoice identity changed");
        }
        if (
          updated.cfdi_status === "stamped" ||
          updated.cfdi_status === "cancelled"
        ) {
          return "processed";
        }
        if (updated.cfdi_status !== "stamping") {
          throw new Error("Recovered invoice is no longer in stamping");
        }
        await processInvoices(context, [updated as unknown as StuckInvoice]);
      }
      break;
    }
    case "E":
      await processCreditNotes(context, [row], []);
      break;
    case "P":
      await processPaymentComplements(context, [row], []);
      break;
  }
  if (
    !context.results.some((result) => settledStampResults.has(result.status))
  ) throw new Error("Asynchronous timbrado remains for reconciliation");
  return "processed";
}

function shouldSkipHint(
  row: DocumentRow | null,
  event: RoutedEvent,
  binding: WebhookScope,
): boolean {
  return row
    ? hasOtherMode(row, documents[event.invoiceType], binding)
    : event.type === "invoice.cancellation_status_updated";
}

async function resolveWebhookDocument(
  admin: Admin,
  env: EnvReader,
  event: WebhookEvent,
  binding: WebhookScope,
  loadClient: typeof getWebhookClient,
) {
  const hinted = event.invoiceType;
  let row: DocumentRow | null = null;
  if (hinted) {
    const route = { ...event, invoiceType: hinted };
    row = await findScopedDocument(admin, route, binding);
    if (shouldSkipHint(row, route, binding)) return null;
  }

  // The signed object may contain only the invoice ID. Get the current type and
  // avoid applying an older event state over changes already visible at the PAC.
  const client = await loadClient(admin, env, binding);
  const current = await retrieveScopedInvoice(client, event.invoiceId, binding);
  const type = current.type;
  if (type !== "I" && type !== "E" && type !== "P") return null;
  if (hinted && hinted !== type) {
    throw new Error("Facturapi document type differs");
  }
  const routed: RoutedEvent = { ...event, invoiceType: type };
  const target = documents[type];
  if (!hinted) row = await findScopedDocument(admin, routed, binding);
  row ??= await recoverStagedReference(admin, routed, binding, current);
  if (!row || hasOtherMode(row, target, binding)) return null;
  assertLinkedIdentity(row, target, current);
  return { routed, target, row, current, client };
}

export async function synchronizeWebhook(
  admin: Admin,
  env: EnvReader,
  event: WebhookEvent,
  binding: WebhookScope,
  loadClient = getWebhookClient,
): Promise<"processed" | "ignored"> {
  const resolved = await resolveWebhookDocument(
    admin,
    env,
    event,
    binding,
    loadClient,
  );
  if (!resolved) return "ignored";
  const { row, target, current, routed, client } = resolved;
  const cancellation = readPacCancellationState(current);
  if (cancellation === "accepted") {
    return await applyCancelState(admin, target, row, current, cancellation);
  }
  if (event.type === "invoice.cancellation_status_updated") {
    return cancellation
      ? await applyCancelState(admin, target, row, current, cancellation)
      : "ignored";
  }
  if (
    row[target.status] !== "stamping" ||
    row[target.cancellation] === "accepted" ||
    (current.status !== "pending" && current.status !== "valid" &&
      current.status !== "failed")
  ) return "ignored";
  return await reconcileStamp(admin, client, routed, binding, row);
}
