import {
  createFacturapiClient,
  createInvoiceWithSignal,
  type FacturapiClient,
} from "../_shared/facturapi/client.ts";
import { classifyPacInvoice } from "../_shared/facturapi/invoiceRecovery.ts";
import { sdkCallWithTimeout } from "../_shared/facturapi/withTimeout.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  archiveCreditNoteFiles,
  evaluateCreditNoteVariance,
  promoteCreditNoteFolioIfNeeded,
} from "./creditNoteArchive.ts";
import type { JsonResponder } from "./creditNoteClaimAndSource.ts";
import {
  type CreditNoteDiag,
  handleCreditNoteCreateError,
  persistNonHitCreditNoteStamp,
} from "./creditNotePacErrors.ts";

export interface PacCreditNoteHit {
  client: FacturapiClient;
  rawPacDoc: {
    id: string;
    uuid?: string;
    status?: string;
    folio_number?: number | string | null;
    total?: unknown;
  };
  facturApiId: string;
  cfdiUuid: string;
}

export async function executeCreditNotePacStamp(params: {
  req: Request;
  supabase: SupabaseLike;
  apiKey: string;
  creditNoteId: string;
  organizationId: string;
  payload: Record<string, unknown>;
  json: JsonResponder;
  onPacAccepted: (facturapiId: string | null, cfdiUuid: string | null) => void;
  diag?: CreditNoteDiag;
}): Promise<
  { ok: false; response: Response } | { ok: true; hit: PacCreditNoteHit }
> {
  const {
    req,
    supabase,
    apiKey,
    creditNoteId,
    organizationId,
    payload,
    json,
    onPacAccepted,
    diag,
  } = params;
  const client = createFacturapiClient(apiKey);

  let fa: PacCreditNoteHit["rawPacDoc"];
  try {
    fa = (await sdkCallWithTimeout((signal) =>
      createInvoiceWithSignal(client, payload, { signal })
    )) as PacCreditNoteHit["rawPacDoc"];
  } catch (err) {
    return await handleCreditNoteCreateError({
      req,
      supabase,
      creditNoteId,
      err,
      json,
      diag,
    });
  }

  const emittedFacturapiId = typeof fa?.id === "string" ? fa.id : null;
  const emittedCfdiUuid = typeof fa?.uuid === "string" ? fa.uuid : null;
  onPacAccepted(emittedFacturapiId, emittedCfdiUuid);

  const pacResult = classifyPacInvoice(fa);
  if (pacResult.kind !== "hit") {
    return await persistNonHitCreditNoteStamp({
      supabase,
      creditNoteId,
      organizationId,
      emittedFacturapiId,
      pacResult,
      json,
      diag,
    });
  }

  return {
    ok: true,
    hit: {
      client,
      rawPacDoc: fa,
      facturApiId: pacResult.facturapi_id,
      cfdiUuid: pacResult.uuid,
    },
  };
}

export async function finalizeStampedCreditNote(params: {
  supabase: SupabaseLike;
  creditNoteId: string;
  initialNcRow: Record<string, unknown>;
  ncRow: Record<string, unknown>;
  hit: PacCreditNoteHit;
  json: JsonResponder;
  diag?: CreditNoteDiag;
}): Promise<Response> {
  const { supabase, creditNoteId, initialNcRow, ncRow, hit, json, diag } =
    params;
  const { client, rawPacDoc, facturApiId, cfdiUuid } = hit;

  const { xmlPath, pdfPath } = await archiveCreditNoteFiles({
    supabase,
    client,
    organizationIdRaw: initialNcRow.organization_id,
    creditNoteId,
    facturApiId,
    cfdiUuid,
    onArchiveError: (err, stage) => diag?.capture(err, 500, stage),
  });

  const { varianceCheck, hasVariance, varianceMessage } =
    evaluateCreditNoteVariance(creditNoteId, ncRow.total, rawPacDoc.total);

  const updRes = await supabase
    .from("credit_notes")
    .update({
      facturapi_invoice_id: facturApiId,
      cfdi_uuid: cfdiUuid,
      cfdi_status: hasVariance ? "error" : "stamped",
      ...(hasVariance ? {} : { status: "stamped" }),
      cfdi_xml_url: xmlPath,
      cfdi_pdf_url: pdfPath,
      cfdi_error_message: varianceMessage,
      ...(varianceCheck
        ? {
          stamp_variance: varianceCheck.variance,
          stamp_variance_checked_at: new Date().toISOString(),
        }
        : {}),
    })
    .eq("id", creditNoteId)
    .eq("organization_id", initialNcRow.organization_id)
    .eq("cfdi_status", "stamping")
    .select("id").maybeSingle();

  if (updRes.error || !updRes.data) {
    diag?.capture(
      updRes.error ?? new Error("Credit note DB update returned no rows"),
      502,
      "stamp_cn_persist",
    );
    console.error("[stamp-credit-note] DB update failed after stamp", {
      credit_note_id: creditNoteId,
      cfdiUuid,
      facturApiId,
    });
    return json({
      error:
        "El CFDI se timbró pero no se pudo guardar en la base de datos. Se reconciliará automáticamente; no reintentes el timbrado manualmente.",
      cfdi_uuid: cfdiUuid,
      reconciling: true,
    }, 502);
  }

  if (hasVariance) {
    diag?.capture(
      new Error("Credit note stamp variance exceeds tolerance"),
      502,
      "stamp_cn_variance",
    );
    return json({
      error: varianceMessage ??
        "Stamp variance exceeds tolerance; credit note not stamped",
      cfdi_uuid: cfdiUuid,
    }, 502);
  }

  const currentNcNum = (ncRow.credit_note_number as string | null) ?? null;
  const finalCreditNoteNumber = await promoteCreditNoteFolioIfNeeded(
    supabase,
    creditNoteId,
    currentNcNum,
    rawPacDoc.folio_number,
  );

  return json({
    success: true,
    cfdi_uuid: cfdiUuid,
    facturapi_invoice_id: facturApiId,
    credit_note_number: finalCreditNoteNumber ?? currentNcNum,
  }, 200);
}
