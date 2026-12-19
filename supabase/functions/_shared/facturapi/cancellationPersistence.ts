import { cancelledDocumentPatch } from "./cancellationResult.ts";
import type {
  CancellationDeps,
  CancellationDocumentAdapter,
  CancellationDocumentInfo,
  ParsedCancelRequest,
} from "./cancellationTypes.ts";
import type { createRequestDiagnostics } from "../edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../http.ts";
import type { SupabaseLike } from "../types.ts";
import { resolveDocumentOrganization } from "../orgContext.ts";
import { loadDocumentRetryFacturapiConfig } from "./documentEnvironment.ts";

export async function resolveAndClaimDocument(input: {
  req: Request;
  supabase: SupabaseLike;
  adapter: CancellationDocumentAdapter;
  parsed: ParsedCancelRequest;
  userId: string;
  isServiceRole: boolean;
  diag: ReturnType<typeof createRequestDiagnostics>;
}): Promise<
  | {
    ok: true;
    organizationId: string;
    requestAt: string;
    claimedInfo: CancellationDocumentInfo;
  }
  | { ok: false; response: Response }
> {
  const { req, supabase, adapter, parsed, userId, isServiceRole, diag } = input;
  const { documentId, motive, substitutionUuid, cancellationReason } = parsed;

  const { data: docRow, error: docErr } = await supabase
    .from(adapter.table)
    .select(adapter.selectColumns)
    .eq("id", documentId)
    .single();
  if (docErr || !docRow) {
    return {
      ok: false,
      response: jsonError(req, 404, adapter.messages.notFound),
    };
  }
  const doc = docRow as Record<string, unknown>;
  const docInfo = adapter.extractDocumentInfo(doc);

  const orgCheck = await resolveDocumentOrganization({
    admin: supabase,
    userId,
    isServiceRole,
    documentOrganizationId: docInfo.organizationId,
  });
  if (!orgCheck.ok) {
    return {
      ok: false,
      response: jsonError(req, orgCheck.status, orgCheck.message),
    };
  }
  diag.organization(orgCheck.organizationId);

  if (adapter.validateDocument) {
    const validationError = await adapter.validateDocument({
      req,
      supabase,
      document: doc,
      motive,
      substitutionUuid,
    });
    if (validationError) return { ok: false, response: validationError };
  }

  const requestAt = new Date().toISOString();
  const claimResult = await adapter.claimDocument({
    req,
    supabase,
    documentId,
    organizationId: orgCheck.organizationId,
    motive,
    substitutionUuid,
    cancellationReason,
    requestAt,
    document: doc,
  });
  if (!claimResult.ok) return { ok: false, response: claimResult.response };

  return {
    ok: true,
    organizationId: orgCheck.organizationId,
    requestAt,
    claimedInfo: adapter.extractDocumentInfo(claimResult.document),
  };
}

export async function resolveConfigOrFail(input: {
  req: Request;
  supabase: SupabaseLike;
  deps: CancellationDeps;
  adapter: CancellationDocumentAdapter;
  organizationId: string;
  rawBody: Record<string, unknown>;
  isServiceRole: boolean;
  documentId: string;
  claimedInfo: CancellationDocumentInfo;
  releaseClaim: () => Promise<void>;
}): Promise<
  | {
    ok: true;
    apiKey: string | null;
    mode: "test" | "live";
    providerId: string | null;
  }
  | { ok: false; response: Response }
> {
  const {
    req,
    supabase,
    deps,
    adapter,
    organizationId,
    rawBody,
    isServiceRole,
    documentId,
    claimedInfo,
    releaseClaim,
  } = input;

  if (!adapter.allowTestStub && !claimedInfo.providerId) {
    await releaseClaim();
    return {
      ok: false,
      response: jsonError(req, 400, adapter.messages.missingProviderIdLive),
    };
  }

  const cfgOutcome = await loadDocumentRetryFacturapiConfig({
    admin: supabase,
    env: deps.env,
    organizationId,
    body: rawBody,
    isServiceRole,
    documentId,
    operation: adapter.operation,
    allowTestStub: adapter.allowTestStub,
    document: {
      mode: claimedInfo.mode,
      documentId,
      providerId: claimedInfo.providerId,
      uuid: claimedInfo.uuid,
      type: claimedInfo.type,
    },
  });
  if (!cfgOutcome.ok) {
    await releaseClaim();
    return {
      ok: false,
      response: jsonError(req, cfgOutcome.status, cfgOutcome.message, {
        code: cfgOutcome.code,
      }),
    };
  }

  const providerId = (claimedInfo.providerId as string | null | undefined) ??
    null;
  const isStub = !cfgOutcome.apiKey || !providerId;
  if (isStub && (!adapter.allowTestStub || cfgOutcome.mode === "live")) {
    await releaseClaim();
    return {
      ok: false,
      response: jsonError(
        req,
        400,
        !cfgOutcome.apiKey
          ? adapter.messages.missingApiKeyLive
          : adapter.messages.missingProviderIdLive,
      ),
    };
  }
  return {
    ok: true,
    apiKey: cfgOutcome.apiKey,
    mode: cfgOutcome.mode,
    providerId,
  };
}

export async function persistCancellationOutcome(input: {
  req: Request;
  supabase: SupabaseLike;
  adapter: CancellationDocumentAdapter;
  documentId: string;
  organizationId: string;
  requestAt: string;
  satStatus: string;
  isStub: boolean;
  parsed: ParsedCancelRequest;
  onPersisted: () => void;
  diag?: ReturnType<typeof createRequestDiagnostics>;
}): Promise<Response> {
  const {
    req,
    supabase,
    adapter,
    documentId,
    organizationId,
    requestAt,
    satStatus,
    isStub,
    parsed,
    onPersisted,
    diag,
  } = input;
  const isAccepted = satStatus === "accepted";
  const { data: saved, error: updateError } = await supabase.from(adapter.table)
    .update({
      ...adapter.buildFinalPatch({
        satStatus,
        isAccepted,
        motive: parsed.motive,
        substitutionUuid: parsed.substitutionUuid,
        cancellationReason: parsed.cancellationReason,
      }),
      ...(isAccepted ? cancelledDocumentPatch(adapter.cancelledPatchKey) : {}),
    })
    .eq("id", documentId)
    .eq("organization_id", organizationId)
    .eq(adapter.statusColumn, "pending")
    .eq(adapter.requestedAtColumn, requestAt)
    .select("id")
    .maybeSingle();

  if (updateError) {
    diag?.capture(updateError, 500, "cfdi_cancel_persist");
    return jsonError(req, 500, adapter.messages.updateFailed);
  }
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
  onPersisted();
  return jsonResponse(req, {
    success: true,
    ...(adapter.includeStubInResponse ? { stub: isStub } : {}),
    cancellation_status: satStatus,
    accepted: isAccepted,
    ...(adapter.warnings?.[satStatus]
      ? { warning: adapter.warnings[satStatus] }
      : {}),
  });
}
