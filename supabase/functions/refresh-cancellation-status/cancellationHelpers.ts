import {
  cancelledDocumentPatch,
  readPacCancellationState,
} from "../_shared/facturapi/cancellationResult.ts";
import {
  createFacturapiClient,
  describeFacturapiError,
  retrieveInvoiceWithSignal,
  updateInvoiceStatusWithSignal,
} from "../_shared/facturapi/client.ts";
import {
  isFacturapiTimeout,
  sdkCallWithTimeout,
} from "../_shared/facturapi/withTimeout.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { isUUID } from "../_shared/validate.ts";

const TERMINAL_STATUSES = new Set(["accepted", "rejected", "expired"]);
const STALE_PENDING_MS = 72 * 60 * 60 * 1000;

export interface TargetDocument {
  table: "payments" | "credit_notes" | "invoices";
  isPayment: boolean;
  hasCreditNote: boolean;
  docId: string;
  operation: "cancel_rep" | "cancel_nc" | "cancel";
  selectColumns: string;
}

export function parseTargetDocument(body: unknown): TargetDocument | null {
  const { invoice_id, credit_note_id, payment_id } = (body ?? {}) as {
    invoice_id?: unknown;
    credit_note_id?: unknown;
    payment_id?: unknown;
  };
  const hasInvoice = isUUID(invoice_id);
  const hasCreditNote = isUUID(credit_note_id);
  const hasPayment = isUUID(payment_id);
  if (Number(hasInvoice) + Number(hasCreditNote) + Number(hasPayment) !== 1) {
    return null;
  }
  const table = hasPayment
    ? "payments"
    : hasCreditNote
    ? "credit_notes"
    : "invoices";
  const isPayment = table === "payments";
  return {
    table,
    isPayment,
    hasCreditNote,
    docId:
      (hasPayment
        ? payment_id
        : hasCreditNote
        ? credit_note_id
        : invoice_id) as string,
    operation: hasPayment
      ? "cancel_rep"
      : hasCreditNote
      ? "cancel_nc"
      : "cancel",
    selectColumns: isPayment
      ? "rep_facturapi_id, rep_facturapi_env, rep_cfdi_uuid, rep_cancellation_status, rep_cfdi_status, rep_cancellation_requested_at, updated_at, organization_id"
      : "facturapi_invoice_id, facturapi_env, cfdi_uuid, cancellation_status, cancellation_requested_at, updated_at, organization_id",
  };
}

export type PacQueryOutcome =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; body: Record<string, unknown> };

export async function fetchFacturapiCancellation(
  apiKey: string,
  fid: string,
): Promise<PacQueryOutcome> {
  const client = createFacturapiClient(apiKey);
  let facturApiInv: Record<string, unknown> = {};
  try {
    try {
      const updated = await sdkCallWithTimeout((signal) =>
        updateInvoiceStatusWithSignal(client, fid, { signal })
      );
      if (updated && typeof updated === "object") {
        facturApiInv = updated as Record<string, unknown>;
      }
    } catch (e) {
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
    return { ok: true, data: facturApiInv };
  } catch (err) {
    if (isFacturapiTimeout(err)) {
      console.warn("[refresh-cancellation-status] facturapi timeout", { fid });
      return {
        ok: false,
        status: 504,
        body: {
          error: "PAC no respondió a tiempo, reintenta",
          code: "TIMEOUT",
          transient: true,
        },
      };
    }
    const desc = describeFacturapiError(err);
    return {
      ok: false,
      status: 502,
      body: {
        error: `Facturapi status error: ${desc.status}`,
        detail: desc.detail,
      },
    };
  }
}

export function resolveNextCancellationStatus(
  inv: Record<string, unknown>,
  target: TargetDocument,
  facturApiInv: Record<string, unknown>,
) {
  const statusColumn = target.isPayment
    ? "rep_cancellation_status"
    : "cancellation_status";
  const observed = inv[statusColumn] as string | null | undefined;
  const prior = observed ?? "none";
  const remotelyObserved = readPacCancellationState(facturApiInv);
  let satStatus = prior;

  if (
    remotelyObserved &&
    remotelyObserved !== "none" &&
    prior !== "accepted" &&
    !(TERMINAL_STATUSES.has(prior) && remotelyObserved === "pending")
  ) {
    satStatus = remotelyObserved;
  } else if (prior === "pending" && remotelyObserved === "none") {
    const requestedAt = ((target.isPayment
      ? inv.rep_cancellation_requested_at
      : inv.cancellation_requested_at) ?? inv.updated_at) as string | null;
    const ageMs = requestedAt
      ? Date.now() - new Date(requestedAt).getTime()
      : 0;
    if (requestedAt && ageMs > STALE_PENDING_MS) {
      console.warn(
        "[refresh-cancellation-status] stale pending >72h, resetting to none",
        { docId: target.docId, requestedAt },
      );
      satStatus = "none";
    }
  }
  return { statusColumn, observed, prior, satStatus };
}

export async function persistCancellationStatus(
  supabase: SupabaseLike,
  params: {
    target: TargetDocument;
    inv: Record<string, unknown>;
    organizationId: string;
    fid: string;
    statusColumn: string;
    observed: string | null | undefined;
    satStatus: string;
  },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const {
    target,
    inv,
    organizationId,
    fid,
    statusColumn,
    observed,
    satStatus,
  } = params;
  const patch = satStatus === "accepted"
    ? cancelledDocumentPatch(
      target.isPayment
        ? "rep"
        : target.hasCreditNote
        ? "credit_note"
        : "invoice",
    )
    : { [statusColumn]: satStatus };
  let update = supabase
    .from(target.table)
    .update(patch)
    .eq("id", target.docId)
    .eq("organization_id", organizationId)
    .eq(target.isPayment ? "rep_facturapi_id" : "facturapi_invoice_id", fid);
  update = observed == null
    ? update.is(statusColumn, null)
    : update.eq(statusColumn, observed);
  if (typeof inv.updated_at === "string") {
    update = update.eq("updated_at", inv.updated_at);
  }
  const { data: updated, error: updateError } = await update
    .select("id")
    .maybeSingle();
  if (updateError) {
    return { status: 500, body: { error: "Failed to update document" } };
  }
  if (!updated) {
    return {
      status: 409,
      body: {
        error:
          "La cancelación cambió durante la consulta. Actualiza su estado.",
        code: "CANCELLATION_STATE_CHANGED",
      },
    };
  }
  return {
    status: 200,
    body: { success: true, cancellation_status: satStatus },
  };
}
