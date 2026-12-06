import type { EdgeDiagnostics } from "../edgeDiagnostics.ts";
import type { SupabaseLike } from "../types.ts";

export interface CancellationDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (key: string) => string | undefined;
  diagnostics?: EdgeDiagnostics;
}

export interface CancellationDocumentInfo {
  organizationId?: string | null;
  mode?: unknown;
  providerId?: unknown;
  uuid?: unknown;
  type: "I" | "E" | "P";
}

export interface CancellationClaimContext {
  req: Request;
  supabase: SupabaseLike;
  documentId: string;
  organizationId: string;
  motive: string;
  substitutionUuid: string | null;
  cancellationReason: string | null;
  requestAt: string;
  document: Record<string, unknown>;
}

export interface CancellationDocumentAdapter {
  logTag: string;
  unhandledTag: string;
  table: string;
  idField: string;
  statusColumn: string;
  requestedAtColumn: string;
  operation: "cancel" | "cancel_rep" | "cancel_nc";
  allowTestStub: boolean;
  includeStubInResponse: boolean;
  includeReasonInRetryPayload: boolean;
  cancelledPatchKey: "invoice" | "rep" | "credit_note";
  warnings?: Record<string, string>;
  messages: {
    invalidId: string;
    invalidMotive: string;
    missingSubstitution: string;
    reasonTooLong: string;
    notFound: string;
    missingApiKeyLive: string;
    missingProviderIdLive: string;
    timeoutError: string;
    updateFailed: string;
  };
  selectColumns: string;
  validateDocument?: (ctx: {
    req: Request;
    supabase: SupabaseLike;
    document: Record<string, unknown>;
    motive: string;
    substitutionUuid: string | null;
  }) => Promise<Response | null> | Response | null;
  claimDocument: (ctx: CancellationClaimContext) => Promise<
    { ok: true; document: Record<string, unknown> } | {
      ok: false;
      response: Response;
    }
  >;
  extractDocumentInfo: (
    doc: Record<string, unknown>,
  ) => CancellationDocumentInfo;
  buildFinalPatch: (input: {
    satStatus: string;
    isAccepted: boolean;
    motive: string;
    substitutionUuid: string | null;
    cancellationReason: string | null;
  }) => Record<string, unknown>;
}

export interface ParsedCancelRequest {
  documentId: string;
  motive: string;
  substitutionUuid: string | null;
  cancellationReason: string | null;
  rawBody: Record<string, unknown>;
}
