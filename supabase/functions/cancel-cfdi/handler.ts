// Pure handler for cancel-cfdi, deps-injected for testability.
import {
  type CancellationDeps,
  type CancellationDocumentAdapter,
  runCancellation,
} from "../_shared/facturapi/cancellationRunner.ts";
import { jsonResponse } from "../_shared/http.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export type CancelCfdiDeps = CancellationDeps;

const CANCELLATION_WARNINGS: Record<string, string> = {
  pending:
    "El SAT marcó la cancelación como pendiente. El receptor tiene 72 horas para aceptar o rechazar.",
  rejected:
    "La solicitud de cancelación fue rechazada. La factura sigue vigente.",
  expired:
    "La solicitud de cancelación venció. La factura sigue vigente; consulta su estado antes de solicitar nuevamente la cancelación.",
};

async function validateInvoiceCancellable(
  req: Request,
  supabase: SupabaseLike,
  invoiceId: string,
): Promise<Response | null> {
  if (typeof supabase.rpc !== "function") return null;
  const cancellableRes = await supabase.rpc("assert_invoice_cancellable", {
    p_invoice_id: invoiceId,
  });
  const rpcData = (cancellableRes as { data: unknown }).data;
  const rpcErr = (cancellableRes as { error: unknown }).error;
  if (rpcErr) {
    return jsonResponse(
      req,
      { error: "No se pudo validar cancelabilidad de la factura" },
      { status: 500 },
    );
  }
  if (typeof rpcData === "string" && rpcData.length > 0) {
    return jsonResponse(req, { error: rpcData }, { status: 409 });
  }
  return null;
}

async function validateSubstitutionUuid(
  req: Request,
  supabase: SupabaseLike,
  inv: Record<string, unknown>,
  substitutionUuid: string,
): Promise<Response | null> {
  const orgId = typeof inv.organization_id === "string"
    ? inv.organization_id
    : null;
  if (!orgId) {
    return jsonResponse(
      req,
      {
        error:
          "No se encontró una factura con el UUID sustituto proporcionado.",
      },
      { status: 400 },
    );
  }
  const subRes = await supabase
    .from("invoices")
    .select("id, cfdi_status, customer_id, cfdi_uuid")
    .eq("cfdi_uuid", substitutionUuid)
    .eq("organization_id", orgId)
    .maybeSingle();
  const sub = (subRes as { data: unknown }).data as
    | { cfdi_status: string; customer_id: string | null; cfdi_uuid: string }
    | null;
  if (!sub) {
    return jsonResponse(
      req,
      {
        error:
          "No se encontró una factura con el UUID sustituto proporcionado.",
      },
      { status: 400 },
    );
  }
  if (sub.cfdi_status !== "stamped") {
    return jsonResponse(
      req,
      { error: "La factura sustituta debe estar timbrada y vigente." },
      { status: 400 },
    );
  }
  if (
    inv.customer_id != null && sub.customer_id != null &&
    inv.customer_id !== sub.customer_id
  ) {
    return jsonResponse(
      req,
      { error: "La factura sustituta debe pertenecer al mismo cliente." },
      { status: 400 },
    );
  }
  return null;
}

const CANCEL_CFDI_ADAPTER: CancellationDocumentAdapter = {
  logTag: "[cancel-cfdi]",
  unhandledTag: "cancel_cfdi_unhandled",
  table: "invoices",
  idField: "invoice_id",
  statusColumn: "cancellation_status",
  requestedAtColumn: "cancellation_requested_at",
  operation: "cancel",
  allowTestStub: true,
  includeStubInResponse: true,
  includeReasonInRetryPayload: true,
  cancelledPatchKey: "invoice",
  warnings: CANCELLATION_WARNINGS,
  selectColumns:
    "id, cfdi_status, total, facturapi_invoice_id, facturapi_env, cfdi_uuid, is_e2e, customer_id, organization_id",
  messages: {
    invalidId: "invoice_id must be a valid UUID",
    invalidMotive: "motive must be one of 01,02,03,04",
    missingSubstitution:
      "substitution_uuid (UUID de factura sustituta) es requerido para motivo 01",
    reasonTooLong: "cancellation_reason too long",
    notFound: "Invoice not found",
    missingApiKeyLive:
      "Facturapi API key no configurada para modo live. No se puede cancelar sin llamar al SAT.",
    missingProviderIdLive:
      "La factura no tiene facturapi_invoice_id (no fue timbrada realmente). No se puede cancelar en modo live.",
    timeoutError: "PAC no respondió a tiempo, reintenta",
    updateFailed: "Failed to update invoice",
  },
  async validateDocument({
    req,
    supabase,
    document: inv,
    motive,
    substitutionUuid,
  }) {
    if (inv.is_e2e === true) {
      return jsonResponse(
        req,
        { error: "E2E invoices cannot be cancelled at SAT" },
        { status: 403 },
      );
    }
    if (inv.cfdi_status !== "stamped") {
      return jsonResponse(
        req,
        { error: "Only stamped invoices can be cancelled" },
        { status: 400 },
      );
    }
    const rpcErr = await validateInvoiceCancellable(
      req,
      supabase,
      inv.id as string,
    );
    if (rpcErr) return rpcErr;

    if (motive === "01" && substitutionUuid) {
      return await validateSubstitutionUuid(
        req,
        supabase,
        inv,
        substitutionUuid,
      );
    }
    return null;
  },
  async claimDocument({
    req,
    supabase,
    documentId,
    organizationId,
    requestAt,
    document,
  }) {
    const claimRes = await supabase
      .from("invoices")
      .update({
        cancellation_status: "pending",
        cancellation_requested_at: requestAt,
      })
      .eq("id", documentId)
      .eq("organization_id", organizationId)
      .eq("cfdi_status", "stamped")
      .in("cancellation_status", ["none", "rejected", "expired"])
      .select("id")
      .maybeSingle();
    if (!(claimRes as { data: unknown }).data) {
      return {
        ok: false,
        response: jsonResponse(
          req,
          {
            error:
              "Ya hay una cancelación en proceso o la factura no está timbrada",
            code: "CANCELLATION_IN_PROGRESS",
          },
          { status: 409 },
        ),
      };
    }
    return { ok: true, document };
  },
  extractDocumentInfo: (doc) => ({
    organizationId: doc.organization_id as string | null | undefined,
    mode: doc.facturapi_env,
    providerId: doc.facturapi_invoice_id,
    uuid: doc.cfdi_uuid,
    type: "I",
  }),
  buildFinalPatch: ({
    satStatus,
    motive,
    substitutionUuid,
    cancellationReason,
  }) => ({
    cancellation_status: satStatus,
    cancellation_motive: motive,
    substitution_uuid: motive === "01" ? substitutionUuid : null,
    cancellation_reason: cancellationReason,
  }),
};

export async function handleCancelCfdi(
  req: Request,
  deps: CancelCfdiDeps,
): Promise<Response> {
  return await runCancellation(req, deps, CANCEL_CFDI_ADAPTER);
}
