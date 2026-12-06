// Pure handler for cancel-credit-note, deps-injected for testability.
import {
  type CancellationDeps,
  type CancellationDocumentAdapter,
  runCancellation,
} from "../_shared/facturapi/cancellationRunner.ts";
import { jsonError } from "../_shared/http.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export type { SupabaseLike };
export type CancelCreditNoteDeps = CancellationDeps;

const CANCEL_CREDIT_NOTE_ADAPTER: CancellationDocumentAdapter = {
  logTag: "[cancel-credit-note]",
  unhandledTag: "cancel_credit_note_unhandled",
  table: "credit_notes",
  idField: "credit_note_id",
  statusColumn: "cancellation_status",
  requestedAtColumn: "cancellation_requested_at",
  operation: "cancel_nc",
  allowTestStub: true,
  includeStubInResponse: true,
  includeReasonInRetryPayload: true,
  cancelledPatchKey: "credit_note",
  selectColumns:
    "organization_id, cfdi_status, cancellation_status, facturapi_invoice_id, facturapi_env, cfdi_uuid",
  messages: {
    invalidId: "credit_note_id must be UUID",
    invalidMotive: "motive must be 01-04",
    missingSubstitution: "substitution_uuid requerido para motivo 01",
    reasonTooLong: "cancellation_reason too long",
    notFound: "Credit note not found",
    missingApiKeyLive:
      "Facturapi API key no configurada para esta empresa en modo live. No se puede cancelar sin llamar al SAT.",
    missingProviderIdLive:
      "La nota de crédito no tiene facturapi_invoice_id (no fue timbrada realmente). No se puede cancelar en modo live.",
    timeoutError:
      "PAC no respondió a tiempo; consulta el estado con refresh-cancellation-status antes de reintentar",
    updateFailed: "Failed to update credit note",
  },
  async validateDocument({ req, document }) {
    if (document.cfdi_status !== "stamped") {
      return jsonError(
        req,
        400,
        "Only stamped credit notes can be cancelled",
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
    const { data: claim } = await supabase
      .from("credit_notes")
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
    if (!claim) {
      return {
        ok: false,
        response: jsonError(
          req,
          409,
          "Ya hay una cancelación en proceso para esta nota de crédito; si fue rechazada o expiró, puedes reintentarla",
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
    type: "E",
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

export async function handleCancelCreditNote(
  req: Request,
  deps: CancelCreditNoteDeps,
): Promise<Response> {
  return await runCancellation(req, deps, CANCEL_CREDIT_NOTE_ADAPTER);
}
