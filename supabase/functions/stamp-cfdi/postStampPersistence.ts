import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { archiveCfdiFiles } from "../_shared/facturapi/archiveCfdiFiles.ts";
import { describeFacturapiError } from "../_shared/facturapi/client.ts";
import { computeStampVariance } from "../_shared/money.ts";
import { stampOutcome } from "../_shared/stampOutcome.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import type { InvoiceGateway } from "./invoiceGateway.ts";
import type { PacStampSuccess } from "./pacExecution.ts";
import type { JsonResponder } from "./preStampValidation.ts";

function evaluateVariance(
  invoiceId: string,
  invoiceTotal: unknown,
  stampedTotal: unknown,
) {
  const varianceCheck = computeStampVariance(invoiceTotal, stampedTotal);
  const hasVariance = Boolean(varianceCheck && !varianceCheck.withinTolerance);
  const varianceMessage = hasVariance && varianceCheck
    ? `Error BL-A5: el total timbrado (${
      Number(stampedTotal).toFixed(2)
    }) difiere del total de la factura (${
      Number(invoiceTotal).toFixed(2)
    }); varianza ${
      varianceCheck.variance.toFixed(2)
    }. El CFDI existe ante el SAT: cancélalo y corrige tasas/descuentos.`
    : null;
  if (hasVariance && varianceCheck) {
    console.error("[stamp-cfdi] BL-A5 stamp variance detectada", {
      invoice_id: invoiceId,
      invoice_total: invoiceTotal,
      stamped_total: stampedTotal,
      variance: varianceCheck.variance,
    });
  }
  return { varianceCheck, hasVariance, varianceMessage };
}

async function promoteDraftFolioIfNeeded(params: {
  supabase: SupabaseLike;
  invoiceId: string;
  currentInvNum: string | null;
  facturApiSeries: string | null;
  facturApiFolio: string | null;
  diag?: ReturnType<typeof createRequestDiagnostics>;
}): Promise<string | null> {
  const {
    supabase,
    invoiceId,
    currentInvNum,
    facturApiSeries,
    facturApiFolio,
    diag,
  } = params;
  if (!facturApiFolio || !currentInvNum?.startsWith("BORRADOR-")) {
    return null;
  }
  const rpcRes = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
  }).rpc("assign_stamped_invoice_number", {
    p_invoice_id: invoiceId,
    p_serie: facturApiSeries,
    p_folio: facturApiFolio,
  });
  const rpcErr = rpcRes.error as { message?: string } | null;
  if (rpcErr) {
    diag?.capture(rpcErr, 500, "stamp_cfdi_folio");
    console.error("[stamp-cfdi] assign_stamped_invoice_number failed", {
      invoice_id: invoiceId,
      err: rpcErr.message,
    });
    return null;
  }
  return rpcRes.data as string;
}

function buildStampedInvoicePatch(input: {
  stamped: PacStampSuccess;
  cfdiXml: string | null;
  xmlPath: string | null;
  pdfPath: string | null;
  hasVariance: boolean;
  varianceMessage: string | null;
  varianceCheck: ReturnType<typeof computeStampVariance>;
  mode: string;
  currentStatus: unknown;
}): Record<string, unknown> {
  const { stamped, hasVariance, varianceCheck, mode } = input;
  return {
    cfdi_uuid: stamped.cfdiUuid,
    cfdi_xml: input.cfdiXml,
    cfdi_xml_url: input.xmlPath,
    cfdi_pdf_url: input.pdfPath,
    cfdi_status: hasVariance ? "error" : "stamped",
    cfdi_error_message: input.varianceMessage,
    ...(varianceCheck
      ? {
        stamp_variance: varianceCheck.variance,
        stamp_variance_checked_at: new Date().toISOString(),
      }
      : {}),
    facturapi_invoice_id: stamped.facturApiId,
    facturapi_env: mode === "live" ? "live" : "test",
    ...(stamped.facturApiSeries ? { serie: stamped.facturApiSeries } : {}),
    ...(stamped.facturApiFolio ? { folio: stamped.facturApiFolio } : {}),
    ...(input.currentStatus === "draft" ? { status: "sent" } : {}),
  };
}

export async function finalizeStampedInvoice(params: {
  supabase: SupabaseLike;
  gateway: InvoiceGateway;
  invoiceId: string;
  organizationId: string;
  inv: Record<string, unknown>;
  mode: string;
  stamped: PacStampSuccess;
  json: JsonResponder;
  diag?: ReturnType<typeof createRequestDiagnostics>;
}): Promise<Response> {
  const {
    supabase,
    gateway,
    invoiceId,
    organizationId,
    inv,
    mode,
    stamped,
    json,
    diag,
  } = params;
  const {
    facturApiInvoice,
    facturApiId,
    cfdiUuid,
    facturApiSeries,
    facturApiFolio,
  } = stamped;

  const {
    cfdiXml,
    xmlPath: xmlStoragePath,
    pdfPath: pdfStoragePath,
  } = await archiveCfdiFiles({
    supabase,
    downloadXml: () => gateway.downloadXml(facturApiId),
    downloadPdf: () => gateway.downloadPdf(facturApiId),
    organizationIdRaw: inv.organization_id,
    basePath: `${invoiceId}/${cfdiUuid}`,
    logTag: "[stamp-cfdi]",
    logContext: { invoice_id: invoiceId },
    formatError: describeFacturapiError,
    onArchiveError: (err, stage) => diag?.capture(err, 500, stage),
  });

  const { varianceCheck, hasVariance, varianceMessage } = evaluateVariance(
    invoiceId,
    inv.total,
    facturApiInvoice.total,
  );

  const patch = buildStampedInvoicePatch({
    stamped,
    cfdiXml,
    xmlPath: xmlStoragePath,
    pdfPath: pdfStoragePath,
    hasVariance,
    varianceMessage,
    varianceCheck,
    mode,
    currentStatus: inv.status,
  });
  const updRes = await supabase
    .from("invoices")
    .update(patch)
    .eq("id", invoiceId)
    .eq("organization_id", organizationId)
    .eq("cfdi_status", "stamping")
    .eq("facturapi_invoice_id", facturApiId)
    .select("id")
    .maybeSingle();

  if (updRes.error || !updRes.data) {
    diag?.capture(
      updRes.error ?? new Error("Invoice DB update returned no rows"),
      500,
      "stamp_cfdi_persist",
    );
    console.error("[stamp-cfdi] DB update failed after stamp", {
      invoice_id: invoiceId,
      cfdiUuid,
    });
    return json({
      error: "Stamped but failed to save to DB",
      code: "STAMP_RECOVERY_REQUIRED",
      ...stampOutcome({ kind: "recovery_required", reference: "saved" }),
    }, 500);
  }

  if (hasVariance) {
    diag?.capture(
      new Error("Stamp variance exceeds tolerance"),
      502,
      "stamp_cfdi_variance",
    );
    return json({
      error: varianceMessage ??
        "Stamp variance exceeds tolerance; invoice not stamped",
      cfdi_uuid: cfdiUuid,
      ...stampOutcome({ kind: "rejected" }),
    }, 502);
  }

  const currentInvNum = (inv.invoice_number as string | null) ?? null;
  const finalInvoiceNumber = await promoteDraftFolioIfNeeded({
    supabase,
    invoiceId,
    currentInvNum,
    facturApiSeries,
    facturApiFolio,
    diag,
  });

  return json({
    success: true,
    cfdi_uuid: cfdiUuid,
    facturapi_invoice_id: facturApiId,
    invoice_number: finalInvoiceNumber ?? currentInvNum,
    stub: false,
    ...stampOutcome({ kind: "issued", cfdi_uuid: cfdiUuid }),
  }, 200);
}
