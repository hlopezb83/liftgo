// Pure handler for refresh-cancellation-status, deps-injected for testability.
import {
  cancelledDocumentPatch,
  readPacCancellationState,
} from "../_shared/facturapi/cancellationResult.ts";
import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { isUUID } from "../_shared/validate.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import {
  createFacturapiClient,
  describeFacturapiError,
  retrieveInvoiceWithSignal,
  updateInvoiceStatusWithSignal,
} from "../_shared/facturapi/client.ts";
import { resolveDocumentOrganization } from "../_shared/orgContext.ts";
import { loadDocumentRetryFacturapiConfig } from "../_shared/facturapi/documentEnvironment.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";

const TERMINAL_STATUSES = new Set(["accepted", "rejected", "expired"]);

export interface RefreshCancellationDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (key: string) => string | undefined;
}

export async function handleRefreshCancellation(
  req: Request,
  deps: RefreshCancellationDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const json = (body: unknown, status: number) =>
    jsonResponse(req, body, { status });

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[refresh-cancellation-status]",
    });
    if (!auth.ok) return json({ error: auth.message }, auth.status);
    const supabase = auth.supabase;

    // M25: acepta invoice_id (facturas) O credit_note_id (notas de crédito).
    // Las NCs con cancelación pendiente ante el SAT no tenían vía de refresh
    // y bloqueaban NCs futuras vía el guard anti-sobre-acreditación (BL-08).
    // N-27: acepta TAMBIÉN payment_id para refrescar la cancelación del REP
    // (complemento de pago) persistida en `payments`.
    const body = await req.json().catch(() => ({}));
    const { invoice_id, credit_note_id, payment_id } = body as {
      invoice_id?: unknown;
      credit_note_id?: unknown;
      payment_id?: unknown;
    };
    const hasInvoice = isUUID(invoice_id);
    const hasCreditNote = isUUID(credit_note_id);
    const hasPayment = isUUID(payment_id);
    const provided = Number(hasInvoice) + Number(hasCreditNote) +
      Number(hasPayment);
    if (provided !== 1) {
      return json(
        {
          error:
            "Provide exactly one of invoice_id, credit_note_id or payment_id (valid UUID)",
        },
        400,
      );
    }
    const table = hasPayment
      ? "payments"
      : hasCreditNote
      ? "credit_notes"
      : "invoices";
    const isPayment = table === "payments";
    const docId = (hasPayment
      ? payment_id
      : hasCreditNote
      ? credit_note_id
      : invoice_id) as string;

    const { data: invoice } = await supabase
      .from(table)
      .select(
        isPayment
          ? "rep_facturapi_id, rep_facturapi_env, rep_cfdi_uuid, rep_cancellation_status, rep_cfdi_status, rep_cancellation_requested_at, updated_at, organization_id"
          : "facturapi_invoice_id, facturapi_env, cfdi_uuid, cancellation_status, cancellation_requested_at, updated_at, organization_id",
      )
      .eq("id", docId)
      .single();
    const inv = invoice as Record<string, unknown> | null;
    const facturapiId =
      (isPayment ? inv?.rep_facturapi_id : inv?.facturapi_invoice_id) as
        | string
        | undefined;
    if (!inv || !facturapiId) {
      return json({ error: "Document has no Facturapi reference" }, 404);
    }

    // Multiempresa · Fase 1: organización derivada del servidor, validada
    // ANTES de leer secretos o llamar al PAC.
    const orgCheck = await resolveDocumentOrganization({
      admin: supabase,
      userId: auth.userId,
      isServiceRole: auth.isServiceRole,
      documentOrganizationId: inv.organization_id as string | null | undefined,
    });
    if (!orgCheck.ok) {
      return json({ error: orgCheck.message }, orgCheck.status);
    }

    const cfgOutcome = await loadDocumentRetryFacturapiConfig({
      admin: supabase,
      env: deps.env,
      organizationId: orgCheck.organizationId,
      body,
      isServiceRole: auth.isServiceRole,
      documentId: docId,
      operation: hasPayment
        ? "cancel_rep"
        : hasCreditNote
        ? "cancel_nc"
        : "cancel",
      document: {
        mode: isPayment ? inv.rep_facturapi_env : inv.facturapi_env,
        documentId: docId,
        providerId: facturapiId,
        uuid: isPayment ? inv.rep_cfdi_uuid : inv.cfdi_uuid,
        type: isPayment ? "P" : hasCreditNote ? "E" : "I",
      },
    });
    if (!cfgOutcome.ok) {
      return json(
        { error: cfgOutcome.message, code: cfgOutcome.code },
        cfgOutcome.status,
      );
    }
    const { apiKey } = cfgOutcome;
    if (!apiKey) {
      return json({ error: "Facturapi key not configured" }, 400);
    }

    const fid = facturapiId;

    const client = createFacturapiClient(apiKey);
    let facturApiInv: Record<string, unknown> = {};
    try {
      // ARQ2-A1: ambas llamadas al PAC con timeout (SDK sin signal → race).
      try {
        const updated = await sdkCallWithTimeout((signal) =>
          updateInvoiceStatusWithSignal(client, fid, { signal })
        );
        if (updated && typeof updated === "object") {
          facturApiInv = updated as Record<string, unknown>;
        }
      } catch (e) {
        // Si updateStatus falla (404 SAT, timeout, etc.) seguimos con retrieve.
        if (isFacturapiTimeout(e)) {
          console.warn("[refresh-cancellation-status] updateStatus timeout", {
            fid,
          });
        }
      }
      if (readPacCancellationState(facturApiInv) === null) {
        facturApiInv = await sdkCallWithTimeout((signal) =>
          retrieveInvoiceWithSignal(client, fid, { signal })
        ) as Record<string, unknown>;
      }
    } catch (err) {
      // ARQ2-A1: timeout → conservar cancellation_status actual, responder 504 transient.
      if (isFacturapiTimeout(err)) {
        console.warn("[refresh-cancellation-status] facturapi timeout", {
          fid,
        });
        return json({
          error: "PAC no respondió a tiempo, reintenta",
          code: "TIMEOUT",
          transient: true,
        }, 504);
      }
      const desc = describeFacturapiError(err);
      return json(
        {
          error: `Facturapi status error: ${desc.status}`,
          detail: desc.detail,
        },
        502,
      );
    }
    const statusColumn = isPayment
      ? "rep_cancellation_status"
      : "cancellation_status";
    const observed = inv[statusColumn] as string | null | undefined;
    const prior = observed ?? "none";
    const remotelyObserved = readPacCancellationState(facturApiInv);
    let satStatus = prior;
    if (
      remotelyObserved && remotelyObserved !== "none" &&
      prior !== "accepted" &&
      !(TERMINAL_STATUSES.has(prior) && remotelyObserved === "pending")
    ) {
      satStatus = remotelyObserved;
    } else if (prior === "pending" && remotelyObserved === "none") {
      // N-11: el PAC no reporta la cancelación pero llevamos >72h en
      // 'pending' → la solicitud quedó huérfana (nunca llegó al SAT o el PAC
      // la perdió). Resetear a 'none' para desbloquear un nuevo intento.
      // R4-14: medir la antigüedad desde la SOLICITUD (columna dedicada que
      // fija el claim), no desde updated_at — cualquier UPDATE ajeno (p. ej.
      // el claim de reconcile-stamping-invoices en cada corrida) reiniciaba
      // el reloj y el reset de 72 h podía no disparar nunca. Fallback a
      // updated_at para filas anteriores a la columna.
      const requestedAt = ((isPayment
        ? inv.rep_cancellation_requested_at
        : inv.cancellation_requested_at) ?? inv.updated_at) as string | null;

      const STALE_PENDING_MS = 72 * 60 * 60 * 1000;
      const ageMs = requestedAt
        ? Date.now() - new Date(requestedAt).getTime()
        : 0;
      if (requestedAt && ageMs > STALE_PENDING_MS) {
        console.warn(
          "[refresh-cancellation-status] stale pending >72h, resetting to none",
          { docId, requestedAt },
        );
        satStatus = "none";
      }
    }
    if (satStatus === prior) {
      return json({ success: true, cancellation_status: prior }, 200);
    }

    const patch = satStatus === "accepted"
      ? cancelledDocumentPatch(
        isPayment ? "rep" : hasCreditNote ? "credit_note" : "invoice",
      )
      : { [statusColumn]: satStatus };
    let update = supabase.from(table).update(patch)
      .eq("id", docId)
      .eq("organization_id", orgCheck.organizationId)
      .eq(isPayment ? "rep_facturapi_id" : "facturapi_invoice_id", fid);
    update = observed == null
      ? update.is(statusColumn, null)
      : update.eq(statusColumn, observed);
    if (typeof inv.updated_at === "string") {
      update = update.eq("updated_at", inv.updated_at);
    }
    const { data: updated, error: updateError } = await update.select("id")
      .maybeSingle();
    if (updateError) {
      return json({ error: "Failed to update document" }, 500);
    }
    if (!updated) {
      return json({
        error:
          "La cancelación cambió durante la consulta. Actualiza su estado.",
        code: "CANCELLATION_STATE_CHANGED",
      }, 409);
    }

    return json({ success: true, cancellation_status: satStatus }, 200);
  } catch (_err) {
    return jsonError(req, 500, "Internal server error");
  }
}
