export type PacCancellationState =
  | "accepted"
  | "pending"
  | "rejected"
  | "expired"
  | "none";

export function readPacCancellationState(
  value: unknown,
): PacCancellationState | null {
  if (!value || typeof value !== "object") return null;
  const response = value as Record<string, unknown>;
  if (response.status === "canceled" || response.status === "cancelled") {
    return "accepted";
  }
  const nested = response.cancellation as { status?: unknown } | undefined;
  const status = response.cancellation_status ?? nested?.status;
  if (status === "accepted") return response.status == null ? status : null;
  // The SAT is still processing verifying. Both states block a new request.
  if (status === "pending" || status === "verifying") return "pending";
  if (status === "rejected" || status === "expired" || status === "none") {
    return status;
  }
  return null;
}

/** A successful transport is not evidence that SAT accepted cancellation. */
export function cancellationResult(value: unknown):
  | { ok: true; status: Exclude<PacCancellationState, "none"> }
  | { ok: false } {
  const status = readPacCancellationState(value);
  return status && status !== "none" ? { ok: true, status } : { ok: false };
}

export function cancelledDocumentPatch(
  kind: "invoice" | "credit_note" | "rep",
  cancelledAt = new Date().toISOString(),
): Record<string, unknown> {
  return kind === "rep"
    ? {
      rep_cancellation_status: "accepted",
      rep_cfdi_status: "cancelled",
      rep_cancelled_at: cancelledAt,
    }
    : {
      cancellation_status: "accepted",
      cfdi_status: "cancelled",
      status: "cancelled",
      cancelled_at: cancelledAt,
    };
}
