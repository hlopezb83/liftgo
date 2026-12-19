import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { archiveCfdiFiles } from "../_shared/facturapi/archiveCfdiFiles.ts";
import { cancelledDocumentPatch } from "../_shared/facturapi/cancellationResult.ts";
import {
  createFacturapiClient,
  createInvoiceWithSignal,
  describeFacturapiError,
  downloadInvoicePdf,
  downloadInvoiceXml,
  type FacturapiClient,
} from "../_shared/facturapi/client.ts";
import { classifyPacInvoice } from "../_shared/facturapi/invoiceRecovery.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { assignRepFolio, repFolioPendingMessage } from "../_shared/repFolio.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import type { PreparedRepContext } from "./repPreparation.ts";

const AMBIGUOUS_4XX = new Set([408, 409, 425, 429]);

type RawRepDoc = {
  id: string;
  uuid?: string;
  status?: string;
  folio_number?: number | string | null;
};

type RepDiag = ReturnType<typeof createRequestDiagnostics>;

async function handleRepCreateError(params: {
  req: Request;
  supabase: SupabaseLike;
  ctx: PreparedRepContext;
  err: unknown;
  diag?: RepDiag;
}): Promise<Response> {
  const { req, supabase, ctx, err, diag } = params;
  if (isFacturapiTimeout(err)) {
    diag?.capture(err, 504, "stamp_rep_pac");
    console.warn("[stamp-payment-complement] facturapi timeout", {
      payment_id: ctx.paymentId,
    });
    return jsonResponse(
      req,
      {
        error: "PAC no respondió a tiempo, reintenta",
        code: "TIMEOUT",
        transient: true,
      },
      { status: 504 },
    );
  }
  const desc = describeFacturapiError(err);
  console.error("Facturapi REP create error:", desc.detail);
  if (desc.status === 409 && desc.code === "idempotency_key_in_use") {
    return jsonResponse(
      req,
      {
        error:
          "Facturapi está procesando o ya registró el complemento de pago. Espera la conciliación.",
        code: "PAC_PENDING",
        reconciling: true,
      },
      { status: 202 },
    );
  }
  const definitiveRejection = desc.status >= 400 && desc.status < 500 &&
    !AMBIGUOUS_4XX.has(desc.status);
  if (!definitiveRejection) {
    await supabase
      .from("payments")
      .update({
        rep_error_message:
          "No se confirmó el resultado del timbrado. Se consultará al PAC antes de permitir otro intento.",
      })
      .eq("id", ctx.paymentId);
    diag?.capture(err, 502, "stamp_rep_pac");
    return jsonError(
      req,
      502,
      "No se confirmó el resultado del timbrado del REP. Espera la conciliación antes de reintentar.",
      { code: "PAC_UNCERTAIN" },
    );
  }
  await ctx.controls.failAfterClaim("error", desc.detail.slice(0, 1000));
  diag?.capture(err, 502, "stamp_rep_pac");
  return jsonError(
    req,
    502,
    desc.message || `Facturapi error: ${desc.status}`,
    { detail: desc.detail },
  );
}

function archiveRepFiles(params: {
  supabase: SupabaseLike;
  client: FacturapiClient;
  organizationIdRaw: unknown;
  invoiceIdRaw: unknown;
  repId: string;
  repUuid: string;
  diag?: RepDiag;
}): Promise<{ xmlPath: string | null; pdfPath: string | null }> {
  return archiveCfdiFiles({
    supabase: params.supabase,
    downloadXml: () => downloadInvoiceXml(params.client, params.repId),
    downloadPdf: () => downloadInvoicePdf(params.client, params.repId),
    organizationIdRaw: params.organizationIdRaw,
    basePath: `${params.invoiceIdRaw}/rep-${params.repUuid}`,
    logTag: "[stamp-payment-complement]",
    logContext: { rep_id: params.repId },
    onArchiveError: (err, stage) => params.diag?.capture(err, 500, stage),
  });
}

async function persistCanceledRep(
  req: Request,
  supabase: SupabaseLike,
  ctx: PreparedRepContext,
  pacResult: Extract<
    ReturnType<typeof classifyPacInvoice>,
    { kind: "canceled" }
  >,
  diag?: RepDiag,
): Promise<Response> {
  const { data, error } = await supabase.from("payments").update({
    ...cancelledDocumentPatch("rep"),
    rep_facturapi_id: pacResult.facturapi_id,
    rep_cfdi_uuid: pacResult.uuid,
    rep_stamping_started_at: null,
    rep_error_message: null,
  }).eq("id", ctx.paymentId).eq("organization_id", ctx.organizationId)
    .eq("rep_cfdi_status", "stamping").select("id").maybeSingle();
  if (!error && data) {
    return jsonError(req, 409, "El REP ya está cancelado en Facturapi.", {
      code: "PAC_CANCELED",
    });
  }
  const err = error ?? new Error("REP cancel save returned no rows");
  diag?.capture(err, 503, "stamp_rep_persist");
  return jsonError(
    req,
    503,
    "No se pudo guardar la cancelación del REP. Espera la conciliación.",
  );
}

async function persistNonHitRepStamp(params: {
  req: Request;
  supabase: SupabaseLike;
  ctx: PreparedRepContext;
  repInvoice: RawRepDoc;
  pacResult: Exclude<ReturnType<typeof classifyPacInvoice>, { kind: "hit" }>;
  diag?: RepDiag;
}): Promise<Response> {
  const { req, supabase, ctx, repInvoice, pacResult, diag } = params;
  if (pacResult.kind === "canceled") {
    return await persistCanceledRep(req, supabase, ctx, pacResult, diag);
  }
  const repId = typeof repInvoice?.id === "string" ? repInvoice.id : null;
  const isPending = pacResult.kind === "pending";
  await supabase.from("payments").update({
    ...(repId ? { rep_facturapi_id: repId } : {}),
    rep_cfdi_status: pacResult.kind === "failed" ? "error" : "stamping",
    rep_error_message: isPending
      ? "Facturapi aceptó el REP; timbrado pendiente de resolución."
      : "Respuesta de Facturapi sin UUID válido. Revisar antes de reemitir.",
  }).eq("id", ctx.paymentId);
  if (!isPending) {
    diag?.capture(
      new Error("Facturapi REP response missing valid UUID"),
      502,
      "stamp_rep_pac",
    );
  }
  return jsonResponse(
    req,
    {
      error: isPending
        ? "Facturapi aceptó el REP; timbrado pendiente de resolución."
        : "Facturapi no devolvió un UUID válido; requiere conciliación.",
      code: isPending ? "PAC_PENDING" : "PAC_INCOMPLETE",
    },
    { status: isPending ? 202 : 502 },
  );
}

export async function executeRepPacAndPersist(params: {
  req: Request;
  supabase: SupabaseLike;
  ctx: PreparedRepContext;
  payload: Record<string, unknown>;
  diag?: RepDiag;
}): Promise<Response> {
  const { req, supabase, ctx, payload, diag } = params;
  const client = createFacturapiClient(ctx.apiKey);

  let repInvoice: RawRepDoc;
  try {
    repInvoice = (await sdkCallWithTimeout((signal) =>
      createInvoiceWithSignal(client, payload, { signal })
    )) as RawRepDoc;
  } catch (err) {
    return await handleRepCreateError({ req, supabase, ctx, err, diag });
  }

  const pacResult = classifyPacInvoice(repInvoice);
  if (pacResult.kind !== "hit") {
    return await persistNonHitRepStamp({
      req,
      supabase,
      ctx,
      repInvoice,
      pacResult,
      diag,
    });
  }

  const repId = pacResult.facturapi_id;
  const repUuid = pacResult.uuid;
  const { xmlPath, pdfPath } = await archiveRepFiles({
    supabase,
    client,
    organizationIdRaw: ctx.invoiceRow.organization_id,
    invoiceIdRaw: ctx.invoiceRow.id,
    repId,
    repUuid,
    diag,
  });

  const { data: updated, error: updErr } = await supabase
    .from("payments")
    .update({
      rep_facturapi_id: repId,
      rep_cfdi_uuid: repUuid,
      rep_cfdi_status: "stamped",
      rep_stamping_started_at: null,
      rep_xml_url: xmlPath,
      rep_pdf_url: pdfPath,
      rep_error_message: null,
    })
    .eq("id", ctx.paymentId)
    .eq("organization_id", ctx.organizationId)
    .eq("rep_cfdi_status", "stamping")
    .select("id").maybeSingle();

  if (updErr || !updated) {
    diag?.capture(
      updErr ?? new Error("REP DB update returned no rows"),
      500,
      "stamp_rep_persist",
    );
    console.error("DB update error after REP stamp:", updErr);
    return jsonError(req, 500, "REP timbrado pero no se pudo guardar en DB");
  }

  const folioRes = await assignRepFolio(supabase, {
    paymentId: ctx.paymentId,
    organizationId: ctx.organizationId,
    folio: repInvoice.folio_number ?? null,
  });
  if (!folioRes.ok) {
    diag?.capture(
      new Error("REP folio assignment failed"),
      503,
      "stamp_rep_persist",
    );
    console.error(
      "[stamp-payment-complement] assign_stamped_rep_number failed",
      {
        payment_id: ctx.paymentId,
        code: folioRes.code,
        err: folioRes.message,
      },
    );
    await supabase
      .from("payments")
      .update({
        rep_error_message: repFolioPendingMessage(folioRes.message),
      })
      .eq("id", ctx.paymentId);
    return jsonError(
      req,
      503,
      `El complemento de pago se timbró correctamente (UUID ${repUuid}), pero no se pudo asignar su folio interno: ${folioRes.message} No se volverá a timbrar; el folio se asignará en la siguiente reconciliación.`,
    );
  }

  return jsonResponse(req, {
    success: true,
    rep_cfdi_uuid: repUuid,
    rep_facturapi_id: repId,
    rep_number: folioRes.repNumber,
    installment_number: ctx.installmentNumber,
  });
}
