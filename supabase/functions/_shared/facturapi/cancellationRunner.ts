import type {
  CancellationDeps,
  CancellationDocumentAdapter,
} from "./cancellationTypes.ts";
import {
  executePacCancellation,
  parseCancelRequest,
} from "./cancellationSteps.ts";
import {
  persistCancellationOutcome,
  resolveAndClaimDocument,
  resolveConfigOrFail,
} from "./cancellationPersistence.ts";
import { handleCors } from "../cors.ts";
import { createRequestDiagnostics } from "../edgeDiagnostics.ts";
import { jsonError } from "../http.ts";
import type { SupabaseLike } from "../types.ts";
import { authenticateWithDeps } from "../authWithDeps.ts";

export type {
  CancellationClaimContext,
  CancellationDeps,
  CancellationDocumentAdapter,
  CancellationDocumentInfo,
} from "./cancellationTypes.ts";

export async function runCancellation(
  req: Request,
  deps: CancellationDeps,
  adapter: CancellationDocumentAdapter,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const diag = createRequestDiagnostics(deps.diagnostics);

  let supabaseRef: SupabaseLike | null = null;
  let docIdRef: string | null = null;
  let claimed = false;
  let pacAttempted = false;
  let requestAt: string | null = null;

  const releaseClaim = async () => {
    if (!claimed || !supabaseRef || !docIdRef) return;
    claimed = false;
    await supabaseRef.from(adapter.table)
      .update({ [adapter.statusColumn]: "none" })
      .eq("id", docIdRef)
      .eq(adapter.statusColumn, "pending")
      .eq(adapter.requestedAtColumn, requestAt);
  };

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: adapter.logTag,
    });
    if (!auth.ok) return jsonError(req, auth.status, auth.message);
    diag.authenticated({
      userId: auth.userId,
      role: auth.isServiceRole ? "service_role" : undefined,
    });
    supabaseRef = auth.supabase;

    const rawBody = (await req.json().catch(() => ({}))) ?? {};
    const parsed = parseCancelRequest(
      req,
      rawBody as Record<string, unknown>,
      adapter,
    );
    if (!parsed.ok) return parsed.response;
    docIdRef = parsed.data.documentId;

    const claimStage = await resolveAndClaimDocument({
      req,
      supabase: auth.supabase,
      adapter,
      parsed: parsed.data,
      userId: auth.userId,
      isServiceRole: auth.isServiceRole,
      diag,
    });
    if (!claimStage.ok) return claimStage.response;
    claimed = true;
    requestAt = claimStage.requestAt;

    const cfg = await resolveConfigOrFail({
      req,
      supabase: auth.supabase,
      deps,
      adapter,
      organizationId: claimStage.organizationId,
      rawBody: parsed.data.rawBody,
      isServiceRole: auth.isServiceRole,
      documentId: docIdRef,
      claimedInfo: claimStage.claimedInfo,
      releaseClaim,
    });
    if (!cfg.ok) return cfg.response;

    let satStatus = "accepted";
    if (cfg.apiKey && cfg.providerId) {
      const pacRes = await executePacCancellation({
        req,
        supabase: auth.supabase,
        adapter,
        apiKey: cfg.apiKey,
        mode: cfg.mode,
        providerId: cfg.providerId,
        documentId: docIdRef,
        motive: parsed.data.motive,
        substitutionUuid: parsed.data.substitutionUuid,
        cancellationReason: parsed.data.cancellationReason,
        releaseClaim,
        onPacAttempted: () => {
          pacAttempted = true;
        },
      });
      if (!pacRes.ok) return pacRes.response;
      satStatus = pacRes.satStatus;
    }

    return await persistCancellationOutcome({
      req,
      supabase: auth.supabase,
      adapter,
      documentId: docIdRef,
      organizationId: claimStage.organizationId,
      requestAt,
      satStatus,
      isStub: !cfg.apiKey || !cfg.providerId,
      parsed: parsed.data,
      onPersisted: () => {
        claimed = false;
      },
    });
  } catch (caught) {
    diag.capture(caught, 500, adapter.unhandledTag);
    if (!pacAttempted) await releaseClaim();
    return jsonError(req, 500, "Internal server error");
  }
}
