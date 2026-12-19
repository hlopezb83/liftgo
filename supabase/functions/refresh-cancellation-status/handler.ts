// Pure handler for refresh-cancellation-status, deps-injected for testability.
import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { loadDocumentRetryFacturapiConfig } from "../_shared/facturapi/documentEnvironment.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { resolveDocumentOrganization } from "../_shared/orgContext.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  fetchFacturapiCancellation,
  parseTargetDocument,
  persistCancellationStatus,
  resolveNextCancellationStatus,
  type TargetDocument,
} from "./cancellationHelpers.ts";

export interface RefreshCancellationDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  env: (key: string) => string | undefined;
  diagnostics?: EdgeDiagnostics;
}

async function resolveCancellationConfig(
  supabase: SupabaseLike,
  deps: RefreshCancellationDeps,
  auth: { userId: string; isServiceRole: boolean },
  target: TargetDocument,
  body: unknown,
): Promise<
  | {
    ok: true;
    inv: Record<string, unknown>;
    facturapiId: string;
    organizationId: string;
    apiKey: string;
  }
  | { ok: false; status: number; body: Record<string, unknown> }
> {
  const { data: invoice } = await supabase
    .from(target.table)
    .select(target.selectColumns)
    .eq("id", target.docId)
    .single();
  const inv = invoice as Record<string, unknown> | null;
  const facturapiId =
    (target.isPayment ? inv?.rep_facturapi_id : inv?.facturapi_invoice_id) as
      | string
      | undefined;
  if (!inv || !facturapiId) {
    return {
      ok: false,
      status: 404,
      body: { error: "Document has no Facturapi reference" },
    };
  }

  const orgCheck = await resolveDocumentOrganization({
    admin: supabase,
    userId: auth.userId,
    isServiceRole: auth.isServiceRole,
    documentOrganizationId: inv.organization_id as string | null | undefined,
  });
  if (!orgCheck.ok) {
    return {
      ok: false,
      status: orgCheck.status,
      body: { error: orgCheck.message },
    };
  }

  const cfgOutcome = await loadDocumentRetryFacturapiConfig({
    admin: supabase,
    env: deps.env,
    organizationId: orgCheck.organizationId,
    body,
    isServiceRole: auth.isServiceRole,
    documentId: target.docId,
    operation: target.operation,
    document: {
      mode: target.isPayment ? inv.rep_facturapi_env : inv.facturapi_env,
      documentId: target.docId,
      providerId: facturapiId,
      uuid: target.isPayment ? inv.rep_cfdi_uuid : inv.cfdi_uuid,
      type: target.isPayment ? "P" : target.hasCreditNote ? "E" : "I",
    },
  });
  if (!cfgOutcome.ok) {
    return {
      ok: false,
      status: cfgOutcome.status,
      body: { error: cfgOutcome.message, code: cfgOutcome.code },
    };
  }
  if (!cfgOutcome.apiKey) {
    return {
      ok: false,
      status: 400,
      body: { error: "Facturapi key not configured" },
    };
  }
  return {
    ok: true,
    inv,
    facturapiId,
    organizationId: orgCheck.organizationId,
    apiKey: cfgOutcome.apiKey,
  };
}

export async function handleRefreshCancellation(
  req: Request,
  deps: RefreshCancellationDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const json = (body: unknown, status: number) =>
    jsonResponse(req, body, { status });
  const diag = createRequestDiagnostics(deps.diagnostics);

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[refresh-cancellation-status]",
      onAuthenticated: diag.authenticated,
    });
    if (!auth.ok) {
      if (auth.status >= 500) {
        diag.capture(
          new Error("Refresh cancellation auth failed"),
          auth.status,
          "refresh_cancel_auth",
        );
      }
      return json({ error: auth.message }, auth.status);
    }
    const supabase = auth.supabase;

    const body = await req.json().catch(() => ({}));
    const target = parseTargetDocument(body);
    if (!target) {
      return json(
        {
          error:
            "Provide exactly one of invoice_id, credit_note_id or payment_id (valid UUID)",
        },
        400,
      );
    }

    const resolved = await resolveCancellationConfig(
      supabase,
      deps,
      auth,
      target,
      body,
    );
    if (!resolved.ok) {
      if (resolved.status >= 500) {
        diag.capture(
          new Error("Refresh cancellation config failed"),
          resolved.status,
          "refresh_cancel_config",
        );
      }
      return json(resolved.body, resolved.status);
    }
    diag.organization(resolved.organizationId);

    const pacOutcome = await fetchFacturapiCancellation(
      resolved.apiKey,
      resolved.facturapiId,
    );
    if (!pacOutcome.ok) {
      if (pacOutcome.status >= 500) {
        diag.capture(
          new Error("Refresh cancellation PAC failed"),
          pacOutcome.status,
          "refresh_cancel_pac",
        );
      }
      return json(pacOutcome.body, pacOutcome.status);
    }

    const { statusColumn, observed, prior, satStatus } =
      resolveNextCancellationStatus(resolved.inv, target, pacOutcome.data);
    if (satStatus === prior) {
      return json({ success: true, cancellation_status: prior }, 200);
    }

    const persisted = await persistCancellationStatus(supabase, {
      target,
      inv: resolved.inv,
      organizationId: resolved.organizationId,
      fid: resolved.facturapiId,
      statusColumn,
      observed,
      satStatus,
    });
    if (persisted.status >= 500) {
      diag.capture(
        new Error("Refresh cancellation persist failed"),
        persisted.status,
        "refresh_cancel_persist",
      );
    }
    return json(persisted.body, persisted.status);
  } catch (err) {
    diag.capture(err, 500, "refresh_cancel_unhandled");
    return jsonError(req, 500, "Internal server error");
  }
}
