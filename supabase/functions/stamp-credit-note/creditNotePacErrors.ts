import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { cancelledDocumentPatch } from "../_shared/facturapi/cancellationResult.ts";
import { describeFacturapiError } from "../_shared/facturapi/client.ts";
import type { classifyPacInvoice } from "../_shared/facturapi/invoiceRecovery.ts";
import { isFacturapiTimeout } from "../_shared/facturapi/withTimeout.ts";
import { jsonResponse } from "../_shared/http.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import type { JsonResponder } from "./creditNoteClaimAndSource.ts";

export type CreditNoteDiag = ReturnType<typeof createRequestDiagnostics>;

async function persistCanceledCreditNote(params: {
  supabase: SupabaseLike;
  creditNoteId: string;
  organizationId: string;
  pacResult: Extract<
    ReturnType<typeof classifyPacInvoice>,
    { kind: "canceled" }
  >;
  json: JsonResponder;
  diag?: CreditNoteDiag;
}): Promise<{ ok: false; response: Response }> {
  const { supabase, creditNoteId, organizationId, pacResult, json, diag } =
    params;
  const { data, error } = await supabase.from("credit_notes").update({
    ...cancelledDocumentPatch("credit_note"),
    facturapi_invoice_id: pacResult.facturapi_id,
    cfdi_uuid: pacResult.uuid,
    cfdi_error_message: null,
  }).eq("id", creditNoteId).eq("organization_id", organizationId)
    .eq("cfdi_status", "stamping").select("id").maybeSingle();
  if (!error && data) {
    return {
      ok: false,
      response: json({
        error: "La nota de crédito ya está cancelada en Facturapi.",
        code: "PAC_CANCELED",
      }, 409),
    };
  }
  diag?.capture(
    error ?? new Error("Credit note cancel save returned no rows"),
    503,
    "stamp_cn_persist",
  );
  return {
    ok: false,
    response: json({
      error:
        "No se pudo guardar la cancelación de la nota de crédito. Espera la conciliación.",
      reconciling: true,
    }, 503),
  };
}

export async function persistNonHitCreditNoteStamp(params: {
  supabase: SupabaseLike;
  creditNoteId: string;
  organizationId: string;
  emittedFacturapiId: string | null;
  pacResult: Exclude<ReturnType<typeof classifyPacInvoice>, { kind: "hit" }>;
  json: JsonResponder;
  diag?: CreditNoteDiag;
}): Promise<{ ok: false; response: Response }> {
  const { supabase, creditNoteId, emittedFacturapiId, pacResult, json, diag } =
    params;
  if (pacResult.kind === "canceled") {
    return await persistCanceledCreditNote({
      supabase,
      creditNoteId,
      organizationId: params.organizationId,
      pacResult,
      json,
      diag,
    });
  }
  const isPending = pacResult.kind === "pending";
  await supabase.from("credit_notes").update({
    ...(emittedFacturapiId ? { facturapi_invoice_id: emittedFacturapiId } : {}),
    cfdi_status: pacResult.kind === "failed" ? "error" : "stamping",
    cfdi_error_message: isPending
      ? "Facturapi aceptó la NC; timbrado pendiente de resolución."
      : "Respuesta de Facturapi sin UUID válido. Revisar antes de reemitir.",
  }).eq("id", creditNoteId).eq("cfdi_status", "stamping");
  if (!isPending) {
    diag?.capture(
      new Error("Facturapi credit note response missing valid UUID"),
      502,
      "stamp_cn_pac",
    );
  }
  return {
    ok: false,
    response: json(
      {
        error: isPending
          ? "Facturapi aceptó la NC; timbrado pendiente de resolución."
          : "Facturapi no devolvió un UUID válido; requiere conciliación.",
        code: isPending ? "PAC_PENDING" : "PAC_INCOMPLETE",
      },
      isPending ? 202 : 502,
    ),
  };
}

function isDefinitiveCnRejection(
  status: number | undefined,
): boolean {
  const ambiguous4xx = new Set([408, 409, 425, 429]);
  return typeof status === "number" && status >= 400 && status < 500 &&
    !ambiguous4xx.has(status);
}

export async function handleCreditNoteCreateError(params: {
  req: Request;
  supabase: SupabaseLike;
  creditNoteId: string;
  err: unknown;
  json: JsonResponder;
  diag?: CreditNoteDiag;
}): Promise<{ ok: false; response: Response }> {
  const { req, supabase, creditNoteId, err, json, diag } = params;
  if (isFacturapiTimeout(err)) {
    diag?.capture(err, 504, "stamp_cn_pac");
    console.warn("[stamp-credit-note] facturapi timeout", {
      credit_note_id: creditNoteId,
    });
    return {
      ok: false,
      response: jsonResponse(
        req,
        {
          error: "PAC no respondió a tiempo, reintenta",
          code: "TIMEOUT",
          transient: true,
        },
        { status: 504 },
      ),
    };
  }
  const desc = describeFacturapiError(err);
  console.error("[stamp-credit-note] facturapi rejected", {
    credit_note_id: creditNoteId,
    status: desc.status,
    code: desc.code,
    message: desc.message,
  });
  if (desc.status === 409 && desc.code === "idempotency_key_in_use") {
    return {
      ok: false,
      response: json({
        error:
          "Facturapi está procesando o ya registró la nota de crédito. Espera la conciliación.",
        code: "PAC_PENDING",
        reconciling: true,
      }, 202),
    };
  }
  diag?.capture(err, 502, "stamp_cn_pac");
  if (!isDefinitiveCnRejection(desc.status)) {
    await supabase.from("credit_notes").update({
      cfdi_error_message:
        "No se confirmó el resultado del timbrado. Se consultará al PAC antes de permitir otro intento.",
    }).eq("id", creditNoteId).eq("cfdi_status", "stamping");
    return {
      ok: false,
      response: json({
        error:
          "No se confirmó el resultado del timbrado de la nota de crédito. Espera la conciliación antes de reintentar.",
        code: "PAC_UNCERTAIN",
      }, 502),
    };
  }
  await supabase.from("credit_notes").update({
    cfdi_status: "error",
    cfdi_error_message: desc.detail.slice(0, 1000),
  }).eq("id", creditNoteId).eq("cfdi_status", "stamping");
  return {
    ok: false,
    response: json(
      { error: `Facturapi error: ${desc.status}`, detail: desc.detail },
      502,
    ),
  };
}
