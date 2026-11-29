import {
  cancellationResult,
  cancelledDocumentPatch,
} from "../_shared/facturapi/cancellationResult.ts";
// Pure handler for cancel-payment-complement, deps-injected for testability.
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { isUUID } from "../_shared/validate.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import {
  cancelInvoiceWithSignal,
  createFacturapiClient,
  describeFacturapiError,
} from "../_shared/facturapi/client.ts";
import { resolveDocumentOrganization } from "../_shared/orgContext.ts";
import { loadDocumentRetryFacturapiConfig } from "../_shared/facturapi/documentEnvironment.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import {
  enqueueCfdiRetry,
  isTransientFacturapiError,
} from "../_shared/cfdiRetryQueue.ts";

export type { SupabaseLike };
// Preserve this operation's legacy contract independently of CFDI-I stamping.
export interface CancelRepDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (key: string) => string | undefined;
  diagnostics?: EdgeDiagnostics;
}

const VALID_MOTIVES = new Set(["01", "02", "03", "04"]);
// M-7: mismos estados SAT que cancel-cfdi/handler.ts.
const CANCELLATION_WARNINGS: Record<string, string> = {
  pending:
    "Cancelación solicitada. El complemento sigue vigente mientras se resuelve.",
  rejected: "La cancelación fue rechazada. Consulta el estado del complemento.",
  expired:
    "La solicitud de cancelación venció. Consulta el estado del complemento.",
};

export async function handleCancelPaymentComplement(
  req: Request,
  deps: CancelRepDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const diag = createRequestDiagnostics(deps.diagnostics);

  // R4-01 (patrón cancel-cfdi): refs fuera del try para liberar el claim en
  // el catch cuando una excepción ocurre ANTES de contactar al PAC; si ya se
  // llamó al PAC, 'pending' es correcto hasta reconciliar vía refresh.
  let supabaseRef: SupabaseLike | null = null;
  let paymentIdRef: string | null = null;
  let claimed = false;
  let pacAttempted = false;
  let requestAt: string | null = null;
  const releaseClaimRef = async () => {
    if (!claimed || !supabaseRef || !paymentIdRef) return;
    claimed = false;
    await supabaseRef.from("payments")
      .update({ rep_cancellation_status: "none" })
      .eq("id", paymentIdRef)
      .eq("rep_cancellation_status", "pending")
      .eq("rep_cancellation_requested_at", requestAt);
  };

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[cancel-payment-complement]",
    });
    if (!auth.ok) return jsonError(req, auth.status, auth.message);
    diag.authenticated({
      userId: auth.userId,
      role: auth.isServiceRole ? "service_role" : undefined,
    });
    const supabase = auth.supabase;
    supabaseRef = supabase;

    const body = await req.json().catch(() => ({}));
    const { payment_id, motive, substitution_uuid, cancellation_reason } =
      body as {
        payment_id?: unknown;
        motive?: unknown;
        substitution_uuid?: unknown;
        cancellation_reason?: unknown;
      };

    if (!isUUID(payment_id)) {
      return jsonError(req, 400, "payment_id must be a valid UUID");
    }
    paymentIdRef = payment_id as string;

    // Fix B v7.90.0: motivo es OBLIGATORIO y debe ser un código válido del SAT.
    // Antes se caía silenciosamente a "02", ocultando errores del cliente.
    if (typeof motive !== "string" || !VALID_MOTIVES.has(motive)) {
      return jsonError(req, 400, "motive must be one of 01,02,03,04");
    }
    const motiveCode = motive;
    // M-7: mismo guard que cancel-cfdi — motivo 01 ("comprobante emitido con
    // errores con relación") exige el UUID del CFDI sustituto; sin él el SAT
    // rechaza el trámite y el REP local queda en un estado ambiguo.
    if (motiveCode === "01" && !isUUID(substitution_uuid)) {
      return jsonError(
        req,
        400,
        "substitution_uuid (UUID de factura sustituta) es requerido para motivo 01",
      );
    }
    if (
      cancellation_reason !== undefined && cancellation_reason !== null &&
      (typeof cancellation_reason !== "string" ||
        cancellation_reason.length > 1000)
    ) {
      return jsonError(req, 400, "cancellation_reason too long");
    }

    // Multiempresa · Fase 1: la organización se valida contra el pago leído
    // de BD ANTES de cualquier claim, update o llamada al PAC.
    const { data: paymentOrgRow, error: paymentOrgErr } = await supabase
      .from("payments")
      .select("organization_id, rep_cfdi_status")
      .eq("id", payment_id)
      .maybeSingle();
    if (paymentOrgErr || !paymentOrgRow) {
      return jsonError(req, 404, "Payment not found");
    }
    const orgCheck = await resolveDocumentOrganization({
      admin: supabase,
      userId: auth.userId,
      isServiceRole: auth.isServiceRole,
      documentOrganizationId: (paymentOrgRow as Record<string, unknown>)
        .organization_id as string | null | undefined,
    });
    if (!orgCheck.ok) {
      console.error("[cancel-payment-complement] organization check failed", {
        payment_id,
        status: orgCheck.status,
      });
      return jsonError(req, orgCheck.status, orgCheck.message);
    }
    const organizationId = orgCheck.organizationId;
    diag.organization(organizationId);

    // N-49: claim atómico pre-PAC — persiste motivo/sustitución/razón y marca
    // rep_cancellation_status='pending' en un solo UPDATE condicionado. Sólo
    // la primera petición concurrente pasa; las demás reciben 409 en vez de
    // mandar una segunda cancelación del REP al SAT.
    requestAt = new Date().toISOString();
    const { data: payment } = await supabase
      .from("payments")
      .update({
        rep_cancellation_status: "pending",
        // R4-14: timestamp dedicado de la solicitud (ver cancel-cfdi).
        rep_cancellation_requested_at: requestAt,
        rep_cancellation_motive: motiveCode,
        rep_substitution_uuid: motiveCode === "01" ? substitution_uuid : null,
        rep_cancellation_reason: typeof cancellation_reason === "string"
          ? cancellation_reason
          : null,
      })
      .eq("id", payment_id)
      .eq("organization_id", organizationId)
      .eq("rep_cfdi_status", "stamped")
      .in("rep_cancellation_status", ["none", "rejected", "expired"])
      .select(
        "rep_facturapi_id, rep_cfdi_status, rep_facturapi_env, rep_cfdi_uuid",
      )
      .maybeSingle();
    if (!payment) {
      const { data: existing } = await supabase
        .from("payments").select("id, rep_cfdi_status").eq("id", payment_id)
        .maybeSingle();
      if (!existing) return jsonError(req, 404, "Payment not found");
      if ((existing as Record<string, unknown>).rep_cfdi_status !== "stamped") {
        return jsonError(req, 400, "El REP no está timbrado");
      }
      // R4-02: 'rejected'/'expired' son reintentables (admite el claim); el
      // 409 ahora solo aplica a una cancelación realmente en curso.
      return jsonError(
        req,
        409,
        "Ya hay una cancelación del REP en proceso; si fue rechazada o expiró, puedes reintentarla",
      );
    }
    claimed = true;
    const pay = payment as Record<string, unknown>;
    if (!pay.rep_facturapi_id) {
      // N-49: sin referencia al PAC no hay nada que cancelar — liberar claim.
      await releaseClaimRef();
      return jsonError(req, 400, "El REP no está timbrado");
    }

    // N-49: helper para liberar el claim cuando la cancelación NUNCA llegó al
    // SAT (config faltante o error del PAC). Si no se libera, un reintento
    // posterior chocaría con su propio 'pending'.
    const releaseClaim = releaseClaimRef;

    const cfgOutcome = await loadDocumentRetryFacturapiConfig({
      admin: supabase,
      env: deps.env,
      organizationId,
      body,
      isServiceRole: auth.isServiceRole,
      documentId: payment_id as string,
      operation: "cancel_rep",
      document: {
        mode: pay.rep_facturapi_env,
        documentId: payment_id,
        providerId: pay.rep_facturapi_id,
        uuid: pay.rep_cfdi_uuid,
        type: "P",
      },
    });
    if (!cfgOutcome.ok) {
      // 8.8.7: configuración fiscal no resoluble ⇒ liberar claim, sin PAC.
      await releaseClaim();
      return jsonError(req, cfgOutcome.status, cfgOutcome.message, {
        code: cfgOutcome.code,
      });
    }
    const { apiKey, mode } = cfgOutcome;
    if (!apiKey) {
      await releaseClaim();
      return jsonError(
        req,
        400,
        "Facturapi key no configurada para esta empresa",
      );
    }

    const client = createFacturapiClient(apiKey);
    let satStatus: string;
    pacAttempted = true;
    try {
      const params: Record<string, string> = { motive: motiveCode };
      if (motiveCode === "01" && substitution_uuid) {
        params.substitution = substitution_uuid as string;
      }
      const cancelJson = await sdkCallWithTimeout((signal) =>
        cancelInvoiceWithSignal(
          client,
          pay.rep_facturapi_id as string,
          params,
          { signal },
        )
      );
      // M-7: mapear la respuesta del PAC como cancel-cfdi — antes se ignoraba
      // cancellation_status y el REP quedaba 'cancelled' en la BD aunque el
      // SAT lo hubiera dejado pendiente/rechazado/expirado.
      const result = cancellationResult(cancelJson);
      if (!result.ok) {
        return jsonResponse(req, {
          error:
            "El PAC no confirmó el estado de cancelación. Consulta su estado antes de reintentar.",
          code: "PAC_UNCERTAIN",
        }, { status: 502 });
      }
      satStatus = result.status;
    } catch (err) {
      if (isFacturapiTimeout(err)) {
        console.warn("[cancel-payment-complement] facturapi timeout", {
          payment_id,
        });
        // R4-05: NO liberar el claim — la cancelación pudo llegar al SAT y
        // solo se perdió la respuesta; reintentar de inmediato arriesga una
        // doble cancelación. Se conserva 'pending' y el estado real se
        // resuelve vía refresh-cancellation-status (igual que cancel-cfdi).
        return jsonResponse(req, {
          error:
            "PAC no respondió a tiempo; consulta el estado con refresh-cancellation-status antes de reintentar",

          code: "TIMEOUT",
          transient: true,
        }, { status: 504 });
      }
      const desc = describeFacturapiError(err);
      // BL-44: encolar reintento solo si el error es transitorio (5xx / red /
      // 429) — la cancelación NO llegó al SAT, así que reintentar es seguro.
      // Mismo patrón que cancel-cfdi / cancel-credit-note; el consumer de la
      // cola (process-cfdi-retry-queue) reinvoca esta función con la operación
      // `cancel_rep`, mapeando invoice_id → payment_id y esparciendo el payload.
      await releaseClaim();
      if (isTransientFacturapiError(desc)) {
        await enqueueCfdiRetry(supabase, {
          operation: "cancel_rep",
          fiscalConfig: { apiKey, mode },
          invoiceId: payment_id as string,
          payload: {
            motive: motiveCode,
            ...(motiveCode === "01" && substitution_uuid
              ? { substitution_uuid }
              : {}),
          },
          errorMessage: `${desc.code ?? ""} ${desc.message}`.trim(),
        });
      }
      return jsonError(req, 502, `Facturapi cancel error: ${desc.status}`, {
        detail: desc.detail,
        transient: isTransientFacturapiError(desc),
      });
    }

    // M-7: solo marcar cancelled cuando el SAT aceptó la cancelación. Con
    // pending/rejected/expired el REP sigue vigente (stamped) — el admin
    // puede refrescar el estado después (mismo criterio que cancel-cfdi).
    const isAccepted = satStatus === "accepted";
    const { data: saved, error: updateError } = await supabase.from("payments")
      .update({
        rep_cancellation_status: satStatus,
        ...(isAccepted ? cancelledDocumentPatch("rep") : {}),
      })
      .eq("id", payment_id)
      .eq("organization_id", organizationId)
      .eq("rep_cancellation_status", "pending")
      .eq("rep_cancellation_requested_at", requestAt)
      .select("id").maybeSingle();
    if (updateError) return jsonError(req, 500, "Failed to update payment");
    if (!saved) {
      return jsonError(
        req,
        409,
        "La cancelación cambió durante la consulta. Actualiza su estado.",
        {
          code: "CANCELLATION_STATE_CHANGED",
        },
      );
    }
    return jsonResponse(req, {
      success: true,
      cancellation_status: satStatus,
      accepted: isAccepted,
      warning: CANCELLATION_WARNINGS[satStatus],
    });
  } catch (caught) {
    diag.capture(caught, 500, "cancel_rep_unhandled");
    // R4-01: solo liberamos el claim si nunca se contactó al PAC; si ya se
    // llamó, el estado 'pending' es correcto hasta reconciliar con el SAT.
    if (!pacAttempted) await releaseClaimRef();

    return jsonError(req, 500, "Internal server error");
  }
}
