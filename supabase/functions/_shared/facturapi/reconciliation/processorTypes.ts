import type { EdgeDiagnostics } from "../../edgeDiagnostics.ts";
import type { getAdminClient } from "../../supabaseClients.ts";
import type { FacturapiClient, FacturapiMode } from "../client.ts";
import type { FacturapiDocumentIdentity } from "../documentEnvironment.ts";
import type { StuckRow } from "./decisions.ts";

type ReconciliationAdmin = ReturnType<typeof getAdminClient>;
export type DocumentRow = Record<string, unknown>;
export interface StuckInvoice extends StuckRow {
  organization_id: string;
  serie: string | null;
  folio: string | null;
  updated_at: string;
  facturapi_env?: string | null;
}
export interface ReconciliationResult {
  invoice_id: string;
  status: string;
  error?: string;
  organization_id?: string;
}
type PacContext = { client: FacturapiClient; mode: FacturapiMode };
type PacForDocument = (
  document: FacturapiDocumentIdentity,
) => Promise<PacContext | { code: string; message: string }>;

/** Webhooks supply a verified binding; the cron supplies a per-row resolver. */
export type ProcessorContext = {
  admin: ReconciliationAdmin;
  organizationId: string;
  outOfBudget: () => boolean;
  results: ReconciliationResult[];
  diag?: Pick<EdgeDiagnostics, "capture" | "withJob">;
} & (PacContext | { resolveDocumentPac: PacForDocument });

export async function resolveProcessorDocument(
  context: ProcessorContext,
  document: FacturapiDocumentIdentity,
): Promise<PacContext | null> {
  if ("resolveDocumentPac" in context) {
    const result = await context.resolveDocumentPac(document);
    if ("client" in result) return result;
    context.results.push({
      invoice_id: document.documentId,
      organization_id: context.organizationId,
      status: result.code,
      error: result.message,
    });
    return null;
  }
  if (document.mode != null && document.mode !== context.mode) return null;
  return context;
}
export interface SelectionContext {
  admin: ReconciliationAdmin;
  cutoff: string;
  manualOrganizationId: string | null;
  rowLimit: number;
}
