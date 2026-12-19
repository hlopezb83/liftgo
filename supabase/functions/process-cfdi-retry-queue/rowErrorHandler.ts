import { nextRetryAt } from "../_shared/cfdiRetryQueue.ts";
import { FiscalRetryContextError } from "../_shared/facturapi/retryContext.ts";
import { decideTerminalStatus } from "./decisions.ts";
import type { AdminClient, QueueResult, QueueRow } from "./invokeTarget.ts";
import {
  markOwnedQueueRow,
  type QueueLease,
  QueueMutationError,
} from "./queueLease.ts";
import { InvoiceRecoveryError } from "./recoveredInvoice.ts";

function queueWriteFailureResult(
  rowId: string,
  queueError: unknown,
  diag?: { capture(error: unknown, status?: number, stage?: string): void },
): QueueResult {
  const status = queueError instanceof QueueMutationError
    ? queueError.kind
    : "queue_write_error";
  if (status === "queue_write_error") {
    diag?.capture(queueError, 500, "retry_queue_write");
  }
  return { id: rowId, status };
}

export async function handleRowException(params: {
  admin: AdminClient;
  lease: QueueLease;
  row: QueueRow;
  nextAttempts: number;
  nowIso: string;
  err: unknown;
  diag?: { capture(error: unknown, status?: number, stage?: string): void };
}): Promise<QueueResult> {
  const { admin, lease, row, nextAttempts, nowIso, err, diag } = params;

  if (err instanceof FiscalRetryContextError) {
    try {
      await markOwnedQueueRow(admin, lease, {
        status: err.kind === "unavailable" ? "pending" : "exhausted",
        attempts: row.attempts,
        last_error: err.message,
        next_retry_at: nextRetryAt(row.attempts + 1).toISOString(),
      });
      return { id: row.id, status: err.code };
    } catch (queueError) {
      return queueWriteFailureResult(row.id, queueError, diag);
    }
  }

  if (err instanceof QueueMutationError) {
    if (err.kind === "queue_write_error") {
      diag?.capture(err, 500, "retry_queue_write");
    }
    return { id: row.id, status: err.kind };
  }

  if (err instanceof InvoiceRecoveryError) {
    try {
      await markOwnedQueueRow(admin, lease, {
        status: "pending",
        attempts: row.attempts,
        last_error:
          "La factura recuperada no se confirmó en BD; revisar antes de volver a timbrar.",
        next_retry_at: nextRetryAt(row.attempts + 1).toISOString(),
      });
      return { id: row.id, status: err.kind };
    } catch (queueError) {
      return queueWriteFailureResult(row.id, queueError, diag);
    }
  }

  const msg = err instanceof Error ? err.message : String(err);
  const queueStatus = decideTerminalStatus(nextAttempts, row.max_attempts);
  try {
    await markOwnedQueueRow(admin, lease, {
      status: queueStatus,
      attempts: nextAttempts,
      last_error: msg.slice(0, 2000),
      next_retry_at: queueStatus === "exhausted"
        ? nowIso
        : nextRetryAt(nextAttempts).toISOString(),
    });
  } catch (queueError) {
    return queueWriteFailureResult(row.id, queueError, diag);
  }
  if (queueStatus === "exhausted") {
    diag?.capture(err, 500, "retry_queue_exhausted");
  }
  return {
    id: row.id,
    status: queueStatus === "exhausted" ? "exhausted" : "retry",
  };
}
