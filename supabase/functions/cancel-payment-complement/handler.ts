// Pure handler for cancel-payment-complement, deps-injected for testability.
import {
  type CancellationDeps,
  type CancellationDocumentAdapter,
  runCancellation,
} from "../_shared/facturapi/cancellationRunner.ts";
import { jsonError } from "../_shared/http.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export type { SupabaseLike };
export type CancelRepDeps = CancellationDeps;

const CANCELLATION_WARNINGS: Record<string, string> = {
  pending:
    "Cancelación solicitada. El complemento sigue vigente mientras se resuelve.",
  rejected: "La cancelación fue rechazada. Consulta el estado del complemento.",
  expired:
    "La solicitud de cancelación venció. Consulta el estado del complemento.",
};

const CANCEL_REP_ADAPTER: CancellationDocumentAdapter = {
  logTag: "[cancel-payment-complement]",
  unhandledTag: "cancel_rep_unhandled",
  table: "payments",
  idField: "payment_id",
  statusColumn: "rep_cancellation_status",
  requestedAtColumn: "rep_cancellation_requested_at",
  operation: "cancel_rep",
  allowTestStub: false,
  includeStubInResponse: false,
  includeReasonInRetryPayload: false,
  cancelledPatchKey: "rep",
  warnings: CANCELLATION_WARNINGS,
  selectColumns: "organization_id, rep_cfdi_status",
  messages: {
    invalidId: "payment_id must be a valid UUID",
    invalidMotive: "motive must be one of 01,02,03,04",
    missingSubstitution:
      "substitution_uuid (UUID de factura sustituta) es requerido para motivo 01",
    reasonTooLong: "cancellation_reason too long",
    notFound: "Payment not found",
    missingApiKeyLive: "Facturapi key no configurada para esta empresa",
    missingProviderIdLive: "El REP no está timbrado",
    timeoutError:
      "PAC no respondió a tiempo; consulta el estado con refresh-cancellation-status antes de reintentar",
    updateFailed: "Failed to update payment",
  },
  async claimDocument({
    req,
    supabase,
    documentId,
    organizationId,
    motive,
    substitutionUuid,
    cancellationReason,
    requestAt,
  }) {
    const { data: payment } = await supabase
      .from("payments")
      .update({
        rep_cancellation_status: "pending",
        rep_cancellation_requested_at: requestAt,
        rep_cancellation_motive: motive,
        rep_substitution_uuid: motive === "01" ? substitutionUuid : null,
        rep_cancellation_reason: cancellationReason,
      })
      .eq("id", documentId)
      .eq("organization_id", organizationId)
      .eq("rep_cfdi_status", "stamped")
      .in("rep_cancellation_status", ["none", "rejected", "expired"])
      .select(
        "rep_facturapi_id, rep_cfdi_status, rep_facturapi_env, rep_cfdi_uuid",
      )
      .maybeSingle();

    if (!payment) {
      const { data: existing } = await supabase
        .from("payments")
        .select("id, rep_cfdi_status")
        .eq("id", documentId)
        .maybeSingle();
      if (!existing) {
        return {
          ok: false,
          response: jsonError(req, 404, "Payment not found"),
        };
      }
      if ((existing as Record<string, unknown>).rep_cfdi_status !== "stamped") {
        return {
          ok: false,
          response: jsonError(req, 400, "El REP no está timbrado"),
        };
      }
      return {
        ok: false,
        response: jsonError(
          req,
          409,
          "Ya hay una cancelación del REP en proceso; si fue rechazada o expiró, puedes reintentarla",
        ),
      };
    }

    return { ok: true, document: payment as Record<string, unknown> };
  },
  extractDocumentInfo: (doc) => ({
    organizationId: doc.organization_id as string | null | undefined,
    mode: doc.rep_facturapi_env,
    providerId: doc.rep_facturapi_id,
    uuid: doc.rep_cfdi_uuid,
    type: "P",
  }),
  buildFinalPatch: ({ satStatus }) => ({
    rep_cancellation_status: satStatus,
  }),
};

export async function handleCancelPaymentComplement(
  req: Request,
  deps: CancelRepDeps,
): Promise<Response> {
  return await runCancellation(req, deps, CANCEL_REP_ADAPTER);
}
