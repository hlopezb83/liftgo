import {
  cancellationResult,
  cancelledDocumentPatch,
} from "../_shared/facturapi/cancellationResult.ts";
// Pure handler for cancel-credit-note, deps-injected for testability.
// Multiempresa · Fase 1: la organización se valida contra la NC leída de BD
// ANTES de cualquier claim, update o llamada al PAC.
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { isNonEmptyString, isUUID } from "../_shared/validate.ts";
import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import {
  cancelInvoiceWithSignal,
  createFacturapiClient,
  describeFacturapiError,
} from "../_shared/facturapi/client.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import {
  enqueueCfdiRetry,
  isTransientFacturapiError,
} from "../_shared/cfdiRetryQueue.ts";
import { resolveDocumentOrganization } from "../_shared/orgContext.ts";
import { loadDocumentRetryFacturapiConfig } from "../_shared/facturapi/documentEnvironment.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export type { SupabaseLike };
// Preserve this operation's legacy contract independently of CFDI-I stamping.
export interface CancelCreditNoteDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (key: string) => string | undefined;
  diagnostics?: EdgeDiagnostics;
}

const VALID_MOTIVES = new Set(["01", "02", "03", "04"]);

/** Campos de la nota de crédito usados por el handler. */
interface CreditNoteRow {
  organization_id?: string | null;
  cfdi_status?: string | null;
  cancellation_status?: string | null;
  facturapi_invoice_id?: string | null;
  facturapi_env?: string | null;
  cfdi_uuid?: string | null;
}

export async function handleCancelCreditNote(
  req: Request,
  deps: CancelCreditNoteDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const diag = createRequestDiagnostics(deps.diagnostics);

  // R4-01 (patrón cancel-cfdi): refs fuera del try para liberar el claim en
  // el catch cuando una excepción ocurre ANTES de contactar al PAC; si ya se
  // llamó al PAC, 'pending' es correcto hasta reconciliar vía refresh.
  let supabaseRef: SupabaseLike | null = null;
  let creditNoteIdRef: string | null = null;
  let claimed = false;
  let pacAttempted = false;
  let requestAt: string | null = null;
  const releaseClaimRef = async () => {
    if (!claimed || !supabaseRef || !creditNoteIdRef) return;
    claimed = false;
    await supabaseRef.from("credit_notes")
      .update({ cancellation_status: "none" })
      .eq("id", creditNoteIdRef)
      .eq("cancellation_status", "pending")
      .eq("cancellation_requested_at", requestAt);
  };

  try {
    // EC-A1: authenticateWithDeps = requireRole + bypass service_role JWT
    // para el consumer de cfdi_retry_queue (mismo patrón que antes tenía
    // requireServiceOrRole).
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[cancel-credit-note]",
    });
    if (!auth.ok) return jsonError(req, auth.status, auth.message);
    diag.authenticated({
      userId: auth.userId,
      role: auth.isServiceRole ? "service_role" : undefined,
    });
    const supabase = auth.supabase;
    supabaseRef = supabase;

    const body = await req.json().catch(() => null);
    const { credit_note_id, motive, substitution_uuid, cancellation_reason } =
      body ?? {};

    if (!isUUID(credit_note_id)) {
      return jsonError(req, 400, "credit_note_id must be UUID");
    }
    creditNoteIdRef = credit_note_id as string;

    if (typeof motive !== "string" || !VALID_MOTIVES.has(motive)) {
      return jsonError(req, 400, "motive must be 01-04");
    }
    if (motive === "01" && !isUUID(substitution_uuid)) {
      return jsonError(req, 400, "substitution_uuid requerido para motivo 01");
    }
    if (cancellation_reason && !isNonEmptyString(cancellation_reason, 1000)) {
      return jsonError(req, 400, "cancellation_reason too long");
    }

    const { data: nc, error: ncErr } = await supabase
      .from("credit_notes")
      .select(
        "organization_id, cfdi_status, cancellation_status, facturapi_invoice_id, facturapi_env, cfdi_uuid",
      )
      .eq("id", credit_note_id)
      .single();
    if (ncErr || !nc) return jsonError(req, 404, "Credit note not found");
    const ncRow = nc as CreditNoteRow;

    // Multiempresa · Fase 1: se valida la organización ANTES del claim, del
    // update y de cualquier llamada al PAC. Nunca se confía en el body.
    const orgCheck = await resolveDocumentOrganization({
      admin: supabase,
      userId: auth.userId,
      isServiceRole: auth.isServiceRole,
      documentOrganizationId: (nc as Record<string, unknown>)
        .organization_id as string | null | undefined,
    });
    if (!orgCheck.ok) {
      console.error("[cancel-credit-note] organization check failed", {
        credit_note_id,
        status: orgCheck.status,
      });
      return jsonError(req, orgCheck.status, orgCheck.message);
    }
    const organizationId = orgCheck.organizationId;
    diag.organization(organizationId);

    if (ncRow.cfdi_status !== "stamped") {
      return jsonError(req, 400, "Only stamped credit notes can be cancelled");
    }

    // N-28: claim atómico estilo cancel-cfdi (S2-2.4). Sólo la primera
    // petición concurrente cambia cancellation_status 'none' → 'pending' sobre
    // una NC timbrada; las demás reciben 409 en vez de mandar una segunda
    // cancelación al SAT.
    requestAt = new Date().toISOString();
    const { data: claim } = await supabase
      .from("credit_notes")
      .update({
        cancellation_status: "pending",
        // R4-14: timestamp dedicado de la solicitud (ver cancel-cfdi).
        cancellation_requested_at: requestAt,
      })
      .eq("id", credit_note_id)
      .eq("organization_id", organizationId)
      .eq("cfdi_status", "stamped")
      .in("cancellation_status", ["none", "rejected", "expired"])
      .select("id")
      .maybeSingle();
    if (!claim) {
      return jsonError(
        req,
        409,
        // R4-02: 'rejected'/'expired' son reintentables (admite el claim).
        "Ya hay una cancelación en proceso para esta nota de crédito; si fue rechazada o expiró, puedes reintentarla",
      );
    }
    claimed = true;
    const releaseClaim = releaseClaimRef;

    const cfgOutcome = await loadDocumentRetryFacturapiConfig({
      admin: supabase,
      env: deps.env,
      organizationId,
      body,
      isServiceRole: auth.isServiceRole,
      documentId: credit_note_id as string,
      operation: "cancel_nc",
      allowTestStub: true,
      document: {
        mode: ncRow.facturapi_env,
        documentId: credit_note_id,
        providerId: ncRow.facturapi_invoice_id,
        uuid: ncRow.cfdi_uuid,
        type: "E",
      },
    });
    if (!cfgOutcome.ok) {
      // 8.8.7: sin configuración resoluble no hay cancelación (ni stub).
      await releaseClaim();
      return jsonError(req, cfgOutcome.status, cfgOutcome.message, {
        code: cfgOutcome.code,
      });
    }
    const { apiKey, mode } = cfgOutcome;

    let satStatus = "accepted";
    const isStub = !apiKey || !ncRow.facturapi_invoice_id;

    if (isStub && mode === "live") {
      // N-28: liberar el claim — la cancelación NUNCA llegó al PAC.
      await releaseClaim();
      // M-2 (mismo guard C-2 que cancel-cfdi/handler.ts): en modo live NUNCA
      // marcamos "aceptada" una cancelación stub. Un stub en live significa
      // (a) API key faltante o (b) nota de crédito sin facturapi_invoice_id
      // (probablemente timbrada como stub en test y migrada a live).
      // Cancelarla fake dejaría el SAT y la BD divergentes.
      return jsonError(
        req,
        400,
        !apiKey
          ? "Facturapi API key no configurada para esta empresa en modo live. No se puede cancelar sin llamar al SAT."
          : "La nota de crédito no tiene facturapi_invoice_id (no fue timbrada realmente). No se puede cancelar en modo live.",
      );
    }

    if (apiKey && ncRow.facturapi_invoice_id) {
      // R5-14: marcar pacAttempted DESPUÉS de construir el cliente (patrón
      // cancel-payment-complement): si createFacturapiClient lanza, el catch
      // externo aún puede liberar el claim.
      const client = createFacturapiClient(apiKey);
      pacAttempted = true;
      const params: Record<string, string> = { motive };
      if (motive === "01" && substitution_uuid) {
        params.substitution = substitution_uuid;
      }
      try {
        const cancelJson = await sdkCallWithTimeout((signal) =>
          cancelInvoiceWithSignal(
            client,
            ncRow.facturapi_invoice_id as string,
            params,
            { signal },
          )
        );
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
          console.warn("[cancel-credit-note] facturapi timeout", {
            credit_note_id,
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
        // N-28: la cancelación no se confirmó ante el SAT — liberar el claim
        // para no bloquear el reintento (manual o vía cola).
        await releaseClaim();
        // B-1: encolar reintento solo si el error es transitorio (5xx / red /
        // 429) — la cancelación NO llegó al SAT, así que reintentar es seguro.
        // Mismo patrón que cancel-cfdi (BL-44); el consumer de la cola
        // (process-cfdi-retry-queue) reinvoca esta función con la operación
        // `cancel_nc`, mapeando invoice_id → credit_note_id y esparciendo el
        // payload plano.
        if (isTransientFacturapiError(desc)) {
          await enqueueCfdiRetry(supabase as unknown as SupabaseLike, {
            operation: "cancel_nc",
            fiscalConfig: { apiKey, mode },
            invoiceId: credit_note_id,
            payload: {
              motive,
              ...(motive === "01" && substitution_uuid
                ? { substitution_uuid }
                : {}),
              ...(cancellation_reason ? { cancellation_reason } : {}),
            },
            errorMessage: `${desc.code ?? ""} ${desc.message}`.trim(),
          });
        }
        return jsonError(req, 502, `Facturapi cancel error: ${desc.status}`, {
          detail: desc.detail,
          transient: isTransientFacturapiError(desc),
        });
      }
    }

    const isAccepted = satStatus === "accepted";
    const { data: saved, error: updateError } = await supabase.from(
      "credit_notes",
    )
      .update({
        cancellation_status: satStatus,
        ...(isAccepted ? cancelledDocumentPatch("credit_note") : {}),
        cancellation_motive: motive,
        substitution_uuid: motive === "01" ? substitution_uuid : null,
        cancellation_reason: cancellation_reason ?? null,
      })
      .eq("id", credit_note_id)
      .eq("organization_id", organizationId)
      .eq("cancellation_status", "pending")
      .eq("cancellation_requested_at", requestAt)
      .select("id").maybeSingle();
    if (updateError) return jsonError(req, 500, "Failed to update credit note");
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
      stub: isStub,
      cancellation_status: satStatus,
      accepted: isAccepted,
    });
  } catch (err) {
    diag.capture(err, 500, "cancel_credit_note_unhandled");
    // R4-01: solo liberamos el claim si nunca se contactó al PAC; si ya se
    // llamó, el estado 'pending' es correcto hasta reconciliar con el SAT.
    if (!pacAttempted) await releaseClaimRef();
    console.error("cancel-credit-note error:", err);

    return jsonError(req, 500, "Internal server error");
  }
}
