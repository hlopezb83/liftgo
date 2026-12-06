import { cancelledDocumentPatch } from "../cancellationResult.ts";
import {
  binaryToBytes,
  binaryToText,
  type FacturapiClient,
  type FacturapiMode,
  describeFacturapiError,
  retryOnFacturapi5xx,
} from "../client.ts";
import { organizationStoragePath } from "../../storagePath.ts";
import { lookupPacInvoice, type PacLookup } from "../invoiceRecovery.ts";
import type {
  DocumentRow,
  ProcessorContext,
  ReconciliationResult,
} from "./processorTypes.ts";

export interface ArchiveCfdiFilesResult {
  xmlText: string | null;
  xmlPath: string | null;
  pdfPath: string | null;
  xmlError: string | null;
  pdfError: string | null;
}

export async function lookupPacSafe(
  client: FacturapiClient,
  documentId: string,
  facturapiId: string | null,
  uuid: string | null,
  logLabel: string,
): Promise<PacLookup> {
  try {
    return await lookupPacInvoice(client, documentId, facturapiId, uuid);
  } catch (err) {
    console.error(`[reconcile-stamping] ${logLabel} lookup failed`, {
      document_id: documentId,
      err: describeFacturapiError(err).message,
    });
    return { kind: "lookup_failed" };
  }
}

export async function downloadAndArchiveCfdiFiles(input: {
  admin: ProcessorContext["admin"];
  client: FacturapiClient;
  organizationId: string;
  documentId: string;
  facturapiId: string;
  xmlRelativePath: string;
  pdfRelativePath: string;
  logLabel: string;
}): Promise<ArchiveCfdiFilesResult> {
  const {
    admin,
    client,
    organizationId,
    documentId,
    facturapiId,
    xmlRelativePath,
    pdfRelativePath,
    logLabel,
  } = input;

  let xmlText: string | null = null;
  let xmlPath: string | null = null;
  let pdfPath: string | null = null;
  let xmlError: string | null = null;
  let pdfError: string | null = null;

  try {
    xmlText = await binaryToText(
      await retryOnFacturapi5xx(() => client.invoices.downloadXml(facturapiId)),
    );
    const path = organizationStoragePath(organizationId, xmlRelativePath);
    const { error: upErr } = await admin.storage.from("cfdi-files").upload(
      path,
      new Blob([xmlText], { type: "application/xml" }),
      { contentType: "application/xml", upsert: true },
    );
    if (upErr) {
      xmlError = (upErr as { message?: string }).message ?? String(upErr);
    } else {
      xmlPath = path;
    }
  } catch (err) {
    xmlError = describeFacturapiError(err).message;
    console.error(`[reconcile-stamping] ${logLabel} xml failed`, {
      document_id: documentId,
      err: xmlError,
    });
  }

  try {
    const pdfBytes = await binaryToBytes(
      await retryOnFacturapi5xx(() => client.invoices.downloadPdf(facturapiId)),
    );
    const path = organizationStoragePath(organizationId, pdfRelativePath);
    const { error: upErr } = await admin.storage.from("cfdi-files").upload(
      path,
      pdfBytes,
      { contentType: "application/pdf", upsert: true },
    );
    if (upErr) {
      pdfError = (upErr as { message?: string }).message ?? String(upErr);
    } else {
      pdfPath = path;
    }
  } catch (err) {
    pdfError = describeFacturapiError(err).message;
    console.error(`[reconcile-stamping] ${logLabel} pdf failed`, {
      document_id: documentId,
      err: pdfError,
    });
  }

  return { xmlText, xmlPath, pdfPath, xmlError, pdfError };
}

export async function runReconcileLoop<T>(
  rows: T[],
  outOfBudget: () => boolean,
  processRow: (row: T) => Promise<"continue" | "abort">,
): Promise<boolean> {
  for (const row of rows) {
    if (outOfBudget()) return true;
    const step = await processRow(row);
    if (step === "abort") return true;
  }
  return false;
}

export interface LookupDecisionAdapter {
  documentId: string;
  mode: FacturapiMode;
  cancelledKey: "invoice" | "rep" | "credit_note";
  persist: (patch: Record<string, unknown>, op: string) => Promise<boolean>;
  results: ReconciliationResult[];
  statuses: {
    canceled: string;
    pending: string;
    manualReview: string;
    deferred: string;
    reverted: string;
  };
  messages: {
    pending: string;
    manualReview: string;
    reverted: string;
  };
  canceledPatch: (
    facturapiId: string,
    uuid: string,
    mode: FacturapiMode,
  ) => Record<string, unknown>;
  pendingPatch: (facturapiId: string, mode: FacturapiMode) => Record<string, unknown>;
  manualReviewPatch: (
    facturapiId: string,
    mode: FacturapiMode,
  ) => Record<string, unknown>;
  deferPatch: () => Record<string, unknown>;
  revertPatch: () => Record<string, unknown>;
  revertError?: string;
}

export async function applyCommonLookupOutcome(
  outcome:
    | { kind: "canceled"; facturapi_id: string; uuid: string }
    | { kind: "pending"; facturapi_id: string }
    | { kind: "manual_review"; facturapi_id: string }
    | { kind: "defer" | "retry_lookup"; consume_attempt: boolean }
    | { kind: "revert" | "revert_error" },
  adapter: LookupDecisionAdapter,
): Promise<void> {
  const { documentId, mode, persist, results, statuses } = adapter;
  if (outcome.kind === "canceled") {
    const ok = await persist({
      ...cancelledDocumentPatch(adapter.cancelledKey),
      ...adapter.canceledPatch(outcome.facturapi_id, outcome.uuid, mode),
    }, "remote cancellation");
    if (ok) results.push({ invoice_id: documentId, status: statuses.canceled });
    return;
  }
  if (outcome.kind === "pending") {
    const ok = await persist(
      adapter.pendingPatch(outcome.facturapi_id, mode),
      "pending state",
    );
    if (ok) results.push({ invoice_id: documentId, status: statuses.pending });
    return;
  }
  if (outcome.kind === "manual_review") {
    const ok = await persist(
      adapter.manualReviewPatch(outcome.facturapi_id, mode),
      "manual review state",
    );
    if (ok) results.push({ invoice_id: documentId, status: statuses.manualReview });
    return;
  }
  if (outcome.kind === "defer" || outcome.kind === "retry_lookup") {
    if (outcome.consume_attempt) {
      const ok = await persist(adapter.deferPatch(), "lookup attempt");
      if (!ok) return;
    }
    results.push({ invoice_id: documentId, status: statuses.deferred });
    return;
  }
  const ok = await persist(adapter.revertPatch(), "revert state");
  if (ok) {
    results.push({
      invoice_id: documentId,
      status: statuses.reverted,
      ...(adapter.revertError ? { error: adapter.revertError } : {}),
    });
  }
}

export function buildFacturapiOrgQuery(
  row: DocumentRow,
  organizationId: string | null,
): string | null {
  return organizationId ?? (row.organization_id as string | null);
}

export async function handleMissingXmlResult(input: {
  documentId: string;
  currentAttempts: number | null;
  decideFailure: (attempts: number | null) => "defer" | "mark_error";
  persist: (patch: Record<string, unknown>, op: string) => Promise<boolean>;
  buildPatch: (attempts: number, exhausted: boolean) => Record<string, unknown>;
  results: ReconciliationResult[];
  exhaustedStatus: string;
  pendingStatus: string;
  xmlError?: string | null;
}): Promise<void> {
  const attempts = (input.currentAttempts ?? 0) + 1;
  const exhausted = input.decideFailure(input.currentAttempts) === "mark_error";
  const ok = await input.persist(input.buildPatch(attempts, exhausted), "XML recovery");
  if (ok) {
    input.results.push({
      invoice_id: input.documentId,
      status: exhausted ? input.exhaustedStatus : input.pendingStatus,
      ...(input.xmlError ? { error: input.xmlError } : {}),
    });
  }
}
