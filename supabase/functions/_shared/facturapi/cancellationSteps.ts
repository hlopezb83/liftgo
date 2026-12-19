import type { createRequestDiagnostics } from "../edgeDiagnostics.ts";
import { cancellationResult } from "./cancellationResult.ts";
import type {
  CancellationDocumentAdapter,
  ParsedCancelRequest,
} from "./cancellationTypes.ts";
import { jsonError, jsonResponse } from "../http.ts";
import { isNonEmptyString, isUUID } from "../validate.ts";
import type { SupabaseLike } from "../types.ts";
import {
  cancelInvoiceWithSignal,
  createFacturapiClient,
  describeFacturapiError,
} from "./client.ts";
import { isFacturapiTimeout, sdkCallWithTimeout } from "./withTimeout.ts";
import {
  enqueueCfdiRetry,
  isTransientFacturapiError,
} from "../cfdiRetryQueue.ts";

const VALID_MOTIVES = new Set(["01", "02", "03", "04"]);
const AMBIGUOUS_4XX = new Set([408, 409, 425, 429]);

function isDefinitiveCancellationRejection(
  status: number | undefined,
  transient: boolean,
): boolean {
  return !transient && typeof status === "number" &&
    status >= 400 && status < 500 && !AMBIGUOUS_4XX.has(status);
}

export function parseCancelRequest(
  req: Request,
  rawBody: Record<string, unknown>,
  adapter: CancellationDocumentAdapter,
): { ok: true; data: ParsedCancelRequest } | { ok: false; response: Response } {
  const docId = rawBody[adapter.idField];
  const motive = rawBody.motive;
  const substitutionUuid = rawBody.substitution_uuid;
  const reason = rawBody.cancellation_reason;
  if (!isUUID(docId)) {
    return {
      ok: false,
      response: jsonError(req, 400, adapter.messages.invalidId),
    };
  }
  if (typeof motive !== "string" || !VALID_MOTIVES.has(motive)) {
    return {
      ok: false,
      response: jsonError(req, 400, adapter.messages.invalidMotive),
    };
  }
  if (motive === "01" && !isUUID(substitutionUuid)) {
    return {
      ok: false,
      response: jsonError(req, 400, adapter.messages.missingSubstitution),
    };
  }
  if (
    reason !== undefined && reason !== null && reason !== "" &&
    !isNonEmptyString(reason, 1000)
  ) {
    return {
      ok: false,
      response: jsonError(req, 400, adapter.messages.reasonTooLong),
    };
  }
  return {
    ok: true,
    data: {
      documentId: docId as string,
      motive,
      substitutionUuid: motive === "01" ? (substitutionUuid as string) : null,
      cancellationReason: typeof reason === "string" && reason.length > 0
        ? reason
        : null,
      rawBody,
    },
  };
}

export async function executePacCancellation(input: {
  req: Request;
  supabase: SupabaseLike;
  adapter: CancellationDocumentAdapter;
  apiKey: string;
  mode: "test" | "live";
  providerId: string;
  documentId: string;
  motive: string;
  substitutionUuid: string | null;
  cancellationReason: string | null;
  releaseClaim: () => Promise<void>;
  onPacAttempted: () => void;
  diag?: ReturnType<typeof createRequestDiagnostics>;
}): Promise<
  { ok: true; satStatus: string } | { ok: false; response: Response }
> {
  const {
    req,
    supabase,
    adapter,
    apiKey,
    mode,
    providerId,
    documentId,
    motive,
    substitutionUuid,
    cancellationReason,
    releaseClaim,
    onPacAttempted,
    diag,
  } = input;

  const client = createFacturapiClient(apiKey);
  onPacAttempted();
  const params: Record<string, string> = { motive };
  if (motive === "01" && substitutionUuid) {
    params.substitution = substitutionUuid;
  }

  try {
    const cancelJson = await sdkCallWithTimeout((signal) =>
      cancelInvoiceWithSignal(client, providerId, params, { signal })
    );
    const result = cancellationResult(cancelJson);
    if (!result.ok) {
      diag?.capture(
        new Error("PAC cancellation status unconfirmed"),
        502,
        "cfdi_cancel_pac",
      );
      return {
        ok: false,
        response: jsonResponse(req, {
          error:
            "El PAC no confirmó el estado de cancelación. Consulta su estado antes de reintentar.",
          code: "PAC_UNCERTAIN",
        }, { status: 502 }),
      };
    }
    return { ok: true, satStatus: result.status };
  } catch (err) {
    if (isFacturapiTimeout(err)) {
      diag?.capture(err, 504, "cfdi_cancel_pac");
      console.warn(`${adapter.logTag} facturapi timeout`, {
        [adapter.idField]: documentId,
      });
      return {
        ok: false,
        response: jsonResponse(req, {
          error: adapter.messages.timeoutError,
          code: "TIMEOUT",
          transient: true,
        }, { status: 504 }),
      };
    }
    const desc = describeFacturapiError(err);
    const transient = isTransientFacturapiError(desc);
    // Keep cancellation_status="pending" on ambiguous/transient failures so no
    // concurrent request starts while SAT may have accepted the cancellation.
    if (isDefinitiveCancellationRejection(desc.status, transient)) {
      await releaseClaim();
    }
    if (transient) {
      await enqueueCfdiRetry(supabase, {
        operation: adapter.operation,
        fiscalConfig: { apiKey, mode },
        invoiceId: documentId,
        payload: {
          motive,
          ...(substitutionUuid ? { substitution_uuid: substitutionUuid } : {}),
          ...(adapter.includeReasonInRetryPayload && cancellationReason
            ? { cancellation_reason: cancellationReason }
            : {}),
        },
        errorMessage: `${desc.code ?? ""} ${desc.message}`.trim(),
      });
    }
    diag?.capture(err, 502, "cfdi_cancel_pac");
    return {
      ok: false,
      response: jsonError(req, 502, `Facturapi cancel error: ${desc.status}`, {
        detail: desc.detail,
        transient,
      }),
    };
  }
}
