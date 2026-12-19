import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { cancelledDocumentPatch } from "../_shared/facturapi/cancellationResult.ts";
import { isTransientFacturapiError } from "../_shared/cfdiRetryQueue.ts";
import { describeFacturapiError } from "../_shared/facturapi/client.ts";
import { classifyPacInvoice } from "../_shared/facturapi/invoiceRecovery.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import { stampOutcome } from "../_shared/stampOutcome.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import type { InvoiceGateway } from "./invoiceGateway.ts";
import type { ClaimControls, JsonResponder } from "./preStampValidation.ts";

const AMBIGUOUS_4XX = new Set([408, 409, 425, 429]);

export interface PacStampSuccess {
  facturApiInvoice: Record<string, unknown>;
  facturApiId: string;
  cfdiUuid: string;
  facturApiSeries: string | null;
  facturApiFolio: string | null;
}

type StampDiag = ReturnType<typeof createRequestDiagnostics>;

function isDefinitiveStampRejection(
  desc: ReturnType<typeof describeFacturapiError>,
  transient: boolean,
): boolean {
  return !transient && typeof desc.status === "number" &&
    desc.status >= 400 && desc.status < 500 && !AMBIGUOUS_4XX.has(desc.status);
}

async function handlePacCreateError(params: {
  err: unknown;
  supabase: SupabaseLike;
  invoiceId: string;
  json: JsonResponder;
  diag?: StampDiag;
}): Promise<Response> {
  const { err, supabase, invoiceId, json, diag } = params;
  const desc = describeFacturapiError(err);
  const isTimeout = isFacturapiTimeout(err) ||
    (err as { code?: string })?.code === "TIMEOUT";
  console.error("[stamp-cfdi] facturapi rejected", {
    invoice_id: invoiceId,
    status: desc.status,
    code: desc.code,
    message: desc.message,
    timeout: isTimeout,
  });
  if (isTimeout) {
    diag?.capture(err, 504, "stamp_cfdi_pac");
    return json({
      error: "Facturapi timeout — reconciliación en curso",
      code: "TIMEOUT",
      status: 504,
      detail: desc.detail,
      transient: true,
      ...stampOutcome({
        kind: "recovery_required",
        reference: "unconfirmed",
      }),
    }, 504);
  }
  if (desc.status === 409 && desc.code === "idempotency_key_in_use") {
    // Facturapi may still be processing the original POST, or have issued it.
    // Keep the stamping claim for exact lookup by external_id in reconciliation.
    diag?.capture(err, 503, "stamp_cfdi_pac");
    return json({
      error:
        "Facturapi está procesando o ya registró el CFDI. Espera la conciliación.",
      code: "STAMP_RECOVERY_REQUIRED",
      ...stampOutcome({ kind: "recovery_required", reference: "unconfirmed" }),
    }, 503);
  }
  diag?.capture(err, 502, "stamp_cfdi_pac");
  if (!isDefinitiveStampRejection(desc, isTransientFacturapiError(desc))) {
    await supabase
      .from("invoices")
      .update({
        cfdi_error_message:
          "No se confirmó el resultado del timbrado. Se consultará al PAC antes de permitir otro intento.",
      })
      .eq("id", invoiceId)
      .eq("cfdi_status", "stamping");
    return json({
      error:
        "No se confirmó el resultado del timbrado del CFDI. Espera la conciliación antes de reintentar.",
      code: "PAC_UNCERTAIN",
      status: desc.status,
      detail: desc.detail,
      transient: true,
      ...stampOutcome({ kind: "recovery_required", reference: "unconfirmed" }),
    }, 502);
  }
  await supabase
    .from("invoices")
    .update({
      cfdi_status: "error",
      cfdi_error_message: desc.detail.slice(0, 1000),
      facturapi_env: null,
    })
    .eq("id", invoiceId);

  const errorText = desc.code ? `${desc.code}: ${desc.message}` : desc.message;
  return json({
    error: errorText,
    code: desc.code,
    status: desc.status,
    detail: desc.detail,
    transient: false,
  }, 502);
}

function resolveNonHitFacturapiId(
  pacResult: Exclude<ReturnType<typeof classifyPacInvoice>, { kind: "hit" }>,
  rawInvoiceId: unknown,
): string | null {
  if ("facturapi_id" in pacResult && pacResult.facturapi_id) {
    return pacResult.facturapi_id;
  }
  return typeof rawInvoiceId === "string" ? rawInvoiceId : null;
}

async function persistCanceledStamp(
  pacResult: Extract<
    ReturnType<typeof classifyPacInvoice>,
    { kind: "canceled" }
  >,
  mode: string,
  controls: ClaimControls,
  json: JsonResponder,
): Promise<Response> {
  const saved = await controls.saveClaim({
    ...cancelledDocumentPatch("invoice"),
    facturapi_invoice_id: pacResult.facturapi_id,
    cfdi_uuid: pacResult.uuid,
    facturapi_env: mode,
    cfdi_error_message: null,
  });
  if (!saved) return controls.unconfirmedRecovery();
  return json({
    error: "El CFDI ya está cancelado en Facturapi.",
    code: "PAC_CANCELED",
    ...stampOutcome({ kind: "rejected" }),
  }, 409);
}

function nonHitStampResponse(
  pacResult: Exclude<ReturnType<typeof classifyPacInvoice>, { kind: "hit" }>,
  facturapiId: string | null,
  json: JsonResponder,
): Response {
  const isPending = pacResult.kind === "pending";
  const reference = facturapiId ? { facturapi_invoice_id: facturapiId } : {};
  const outcome = pacResult.kind === "failed"
    ? { kind: "rejected" as const }
    : {
      kind: "recovery_required" as const,
      reference: facturapiId ? "saved" as const : "unconfirmed" as const,
    };
  return json(
    {
      error: isPending
        ? "Facturapi aceptó el CFDI; timbrado pendiente de resolución."
        : "Facturapi no devolvió un UUID válido; requiere conciliación.",
      code: isPending ? "PAC_PENDING" : "PAC_INCOMPLETE",
      ...reference,
      ...stampOutcome(outcome),
    },
    isPending ? 202 : 502,
  );
}

async function handleNonHitPacResult(params: {
  pacResult: Exclude<ReturnType<typeof classifyPacInvoice>, { kind: "hit" }>;
  rawInvoiceId: unknown;
  mode: string;
  controls: ClaimControls;
  json: JsonResponder;
  diag?: StampDiag;
}): Promise<Response> {
  const { pacResult, rawInvoiceId, mode, controls, json, diag } = params;
  if (pacResult.kind === "canceled") {
    return await persistCanceledStamp(pacResult, mode, controls, json);
  }
  const facturapiId = resolveNonHitFacturapiId(pacResult, rawInvoiceId);
  const reference = facturapiId ? { facturapi_invoice_id: facturapiId } : {};
  const isPending = pacResult.kind === "pending";
  const saved = await controls.saveClaim({
    ...reference,
    facturapi_env: mode === "live" ? "live" : "test",
    cfdi_status: pacResult.kind === "failed" ? "error" : "stamping",
    cfdi_error_message: isPending
      ? "Facturapi aceptó el CFDI; timbrado pendiente de resolución."
      : "Respuesta de Facturapi sin UUID válido. Revisar antes de reemitir.",
  });
  if (!saved) return controls.unconfirmedRecovery();
  if (!isPending) {
    diag?.capture(
      new Error("Facturapi response missing valid UUID"),
      502,
      "stamp_cfdi_pac",
    );
  }
  return nonHitStampResponse(pacResult, facturapiId, json);
}

export async function executePacStamp(params: {
  supabase: SupabaseLike;
  gateway: InvoiceGateway;
  payload: Record<string, unknown>;
  invoiceId: string;
  mode: string;
  controls: ClaimControls;
  json: JsonResponder;
  onProviderResponded: () => void;
  onRecoveryReferenceSaved: () => void;
  diag?: StampDiag;
}): Promise<
  { ok: false; response: Response } | { ok: true; stamped: PacStampSuccess }
> {
  const {
    supabase,
    gateway,
    payload,
    invoiceId,
    mode,
    controls,
    json,
    onProviderResponded,
    onRecoveryReferenceSaved,
    diag,
  } = params;

  let facturApiInvoice: { id: string; uuid?: string; status?: string };
  try {
    facturApiInvoice = await sdkCallWithTimeout(
      (signal) => gateway.create(payload, { signal }),
    ) as { id: string; uuid?: string; status?: string };
  } catch (err) {
    return {
      ok: false,
      response: await handlePacCreateError({
        err,
        supabase,
        invoiceId,
        json,
        diag,
      }),
    };
  }

  onProviderResponded();
  const pacResult = classifyPacInvoice(facturApiInvoice);
  if (pacResult.kind !== "hit") {
    return {
      ok: false,
      response: await handleNonHitPacResult({
        pacResult,
        rawInvoiceId: facturApiInvoice.id,
        mode,
        controls,
        json,
        diag,
      }),
    };
  }

  const savedRef = await controls.saveClaim({
    facturapi_invoice_id: pacResult.facturapi_id,
    cfdi_uuid: pacResult.uuid,
    facturapi_env: mode === "live" ? "live" : "test",
  });
  if (!savedRef) {
    return { ok: false, response: controls.unconfirmedRecovery() };
  }
  onRecoveryReferenceSaved();

  const rawRec = facturApiInvoice as Record<string, unknown>;
  const facturApiSeries = (rawRec.series as string | null | undefined) ?? null;
  const folioRaw = rawRec.folio_number as number | string | null | undefined;
  const facturApiFolio = folioRaw !== null && folioRaw !== undefined
    ? String(folioRaw)
    : null;

  return {
    ok: true,
    stamped: {
      facturApiInvoice: rawRec,
      facturApiId: pacResult.facturapi_id,
      cfdiUuid: pacResult.uuid,
      facturApiSeries,
      facturApiFolio,
    },
  };
}
