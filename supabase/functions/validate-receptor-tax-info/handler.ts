// Pure handler for validate-receptor-tax-info.
// Consulta el endpoint público de Facturapi `/v2/tools/tax_id_validation`
// para descubrir qué campo del receptor no coincide con la Constancia de
// Situación Fiscal registrada en el SAT. No consume timbre.
import { handleCors } from "../_shared/cors.ts";
import { jsonResponse } from "../_shared/http.ts";
import { isUUID } from "../_shared/validate.ts";
import {
  buildReceptorTaxPayload,
  loadOrgFacturapiApiKey,
  type ReceptorTaxPayload,
} from "../_shared/facturapi/receptorValidation.ts";
import {
  RFC_PUBLICO_GENERAL,
  validateTaxIdWithPac,
} from "../_shared/facturapi/validateTaxId.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  authenticateWithDeps,
  type CallerLike,
} from "../_shared/authWithDeps.ts";
import {
  assertDocumentOrganization,
  resolveCallerOrganization,
  resolveDocumentOrganization,
} from "../_shared/orgContext.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";

export type { SupabaseLike };

export interface ValidateReceptorDeps {
  createCallerClient: (authHeader: string) => CallerLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (k: string) => string | undefined;
  diagnostics?: EdgeDiagnostics;
}

interface ValidationResult {
  is_valid: boolean;
  errors: Array<{ path: string; message: string; code?: string }>;
  sent: ReceptorTaxPayload;
}

type JsonRespond = (body: unknown, status: number) => Response;

async function resolveInvoiceForValidation(params: {
  supabase: SupabaseLike;
  invoiceId: string;
  userId: string;
  isServiceRole: boolean;
}): Promise<
  | { ok: true; inv: Record<string, unknown>; organizationId: string }
  | { ok: false; status: number; message: string }
> {
  const { supabase, invoiceId, userId, isServiceRole } = params;
  let scopedOrgId: string | null = null;
  if (!isServiceRole) {
    const callerOrg = await resolveCallerOrganization(supabase, userId);
    if (!callerOrg.ok) {
      return {
        ok: false,
        status: callerOrg.status,
        message: callerOrg.message,
      };
    }
    scopedOrgId = callerOrg.organizationId;
  }

  let invoiceQuery = supabase
    .from("invoices")
    .select(
      "id, organization_id, customer_id, customer_name, receptor_rfc, receptor_razon_social, receptor_regimen_fiscal, receptor_domicilio_fiscal_cp",
    )
    .eq("id", invoiceId);
  if (scopedOrgId) {
    invoiceQuery = invoiceQuery.eq("organization_id", scopedOrgId);
  }

  const { data: invoice, error: invErr } = await invoiceQuery.single();
  if (invErr || !invoice) {
    return { ok: false, status: 404, message: "Invoice not found" };
  }
  const inv = invoice as Record<string, unknown>;
  const docOrgId = inv.organization_id as string | null | undefined;
  const orgRes = scopedOrgId !== null
    ? assertDocumentOrganization({
      callerOrganizationId: scopedOrgId,
      documentOrganizationId: docOrgId,
    })
    : await resolveDocumentOrganization({
      admin: supabase,
      userId,
      isServiceRole,
      documentOrganizationId: docOrgId,
    });
  if (!orgRes.ok) {
    return { ok: false, status: orgRes.status, message: orgRes.message };
  }
  return { ok: true, inv, organizationId: orgRes.organizationId };
}

async function runPacTaxValidation(params: {
  sent: ReceptorTaxPayload;
  apiKey: string;
  fetchImpl: typeof fetch;
  diagnostics: ReturnType<typeof createRequestDiagnostics>;
  json: JsonRespond;
}): Promise<Response> {
  const { sent, apiKey, fetchImpl, diagnostics, json } = params;
  const outcome = await validateTaxIdWithPac(sent, apiKey, fetchImpl);
  if (outcome.kind === "timeout") {
    diagnostics.capture(new Error("PAC validation timed out"), 504);
    return json(
      {
        error: "PAC no respondió a tiempo, reintenta",
        code: "TIMEOUT",
        transient: true,
      },
      504,
    );
  }
  if (outcome.kind === "http_error") {
    diagnostics.capture(new Error("PAC validation request failed"), 502);
    return json(
      {
        error: `Error del PAC (${outcome.status})`,
        detail: outcome.message,
      },
      502,
    );
  }
  const result: ValidationResult = {
    is_valid: outcome.kind === "valid",
    errors: outcome.kind === "mismatch" ? outcome.errors : [],
    sent,
  };
  return json(result, 200);
}

export async function handleValidateReceptor(
  req: Request,
  deps: ValidateReceptorDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const json: JsonRespond = (body, status) =>
    jsonResponse(req, body, { status });
  const diagnostics = createRequestDiagnostics(deps.diagnostics);

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[validate-receptor-tax-info]",
      onAuthenticated: diagnostics.authenticated,
    });
    if (!auth.ok) return json({ error: auth.message }, auth.status);

    const body = await req.json().catch(() => null);
    const invoice_id = body?.invoice_id;
    if (!isUUID(invoice_id)) {
      return json({ error: "invoice_id must be UUID" }, 400);
    }

    const resolved = await resolveInvoiceForValidation({
      supabase: auth.supabase,
      invoiceId: invoice_id,
      userId: auth.userId,
      isServiceRole: auth.isServiceRole,
    });
    if (!resolved.ok) return json({ error: resolved.message }, resolved.status);
    diagnostics.organization(resolved.organizationId);

    const cfg = await loadOrgFacturapiApiKey({
      admin: auth.supabase,
      env: deps.env,
      organizationId: resolved.organizationId,
    });
    if (!cfg.ok) return json({ error: cfg.message }, cfg.status);

    const { inv } = resolved;
    const sent = buildReceptorTaxPayload({
      rfc: inv.receptor_rfc,
      razonSocial: inv.receptor_razon_social,
      fallbackName: inv.customer_name,
      regimenFiscal: inv.receptor_regimen_fiscal,
      codigoPostal: inv.receptor_domicilio_fiscal_cp,
    });
    if (!sent.tax_id || !sent.legal_name || !sent.tax_system || !sent.zip) {
      return json(
        {
          error:
            "Faltan datos fiscales del receptor (RFC, razón social, régimen o CP). Complétalos antes de validar.",
          sent,
        },
        400,
      );
    }
    if (sent.tax_id === RFC_PUBLICO_GENERAL) {
      return json(
        {
          is_valid: true,
          errors: [],
          sent,
          note: "Público en General no se valida contra SAT.",
        } as ValidationResult,
        200,
      );
    }
    return await runPacTaxValidation({
      sent,
      apiKey: cfg.apiKey,
      fetchImpl: deps.fetchImpl,
      diagnostics,
      json,
    });
  } catch (err) {
    diagnostics.capture(err, 500);
    console.error("[validate-receptor-tax-info] error:", err);
    return jsonResponse(
      req,
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
