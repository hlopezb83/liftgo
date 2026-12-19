import { archiveCfdiFiles } from "../_shared/facturapi/archiveCfdiFiles.ts";
import {
  downloadInvoicePdf,
  downloadInvoiceXml,
  type FacturapiClient,
} from "../_shared/facturapi/client.ts";
import { computeStampVariance } from "../_shared/money.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export function archiveCreditNoteFiles(params: {
  supabase: SupabaseLike;
  client: FacturapiClient;
  organizationIdRaw: unknown;
  creditNoteId: string;
  facturApiId: string;
  cfdiUuid: string;
  onArchiveError?: (error: unknown, stage: string) => void;
}): Promise<{ xmlPath: string | null; pdfPath: string | null }> {
  const {
    supabase,
    client,
    organizationIdRaw,
    creditNoteId,
    facturApiId,
    cfdiUuid,
    onArchiveError,
  } = params;
  return archiveCfdiFiles({
    supabase,
    downloadXml: () => downloadInvoiceXml(client, facturApiId),
    downloadPdf: () => downloadInvoicePdf(client, facturApiId),
    organizationIdRaw,
    basePath: `credit-notes/${creditNoteId}/${cfdiUuid}`,
    logTag: "[stamp-credit-note]",
    logContext: { credit_note_id: creditNoteId },
    onArchiveError,
  });
}

export function evaluateCreditNoteVariance(
  creditNoteId: string,
  expectedTotal: unknown,
  stampedTotal: unknown,
) {
  const varianceCheck = computeStampVariance(expectedTotal, stampedTotal);
  const hasVariance = Boolean(varianceCheck && !varianceCheck.withinTolerance);
  const varianceMessage = hasVariance && varianceCheck
    ? `Error BL-A5: el total timbrado (${
      Number(stampedTotal).toFixed(2)
    }) difiere del total de la nota de crédito (${
      Number(expectedTotal).toFixed(2)
    }); varianza ${
      varianceCheck.variance.toFixed(2)
    }. El CFDI de egreso existe ante el SAT: cancélalo y corrige tasas/descuentos.`
    : null;
  if (hasVariance && varianceCheck) {
    console.error("[stamp-credit-note] BL-A5 stamp variance detectada", {
      credit_note_id: creditNoteId,
      credit_note_total: expectedTotal,
      stamped_total: stampedTotal,
      variance: varianceCheck.variance,
    });
  }
  return { varianceCheck, hasVariance, varianceMessage };
}

export async function promoteCreditNoteFolioIfNeeded(
  supabase: SupabaseLike,
  creditNoteId: string,
  currentNcNum: string | null,
  folioRaw: number | string | null | undefined,
): Promise<string | null> {
  const facturApiFolio = folioRaw !== null && folioRaw !== undefined
    ? String(folioRaw)
    : null;
  if (!facturApiFolio || !currentNcNum?.startsWith("BORRADOR-NC-")) {
    return null;
  }
  const rpcRes = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
  }).rpc("assign_stamped_credit_note_number", {
    p_credit_note_id: creditNoteId,
    p_folio: facturApiFolio,
  });
  const rpcErr = rpcRes.error as { message?: string } | null;
  if (rpcErr) {
    console.error(
      "[stamp-credit-note] assign_stamped_credit_note_number failed",
      { credit_note_id: creditNoteId, err: rpcErr.message },
    );
    return null;
  }
  return rpcRes.data as string;
}
