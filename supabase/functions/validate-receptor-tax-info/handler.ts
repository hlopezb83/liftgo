// Pure handler for validate-receptor-tax-info.
// Consulta el endpoint público de Facturapi `/v2/tools/tax_id_validation`
// para descubrir qué campo del receptor no coincide con la Constancia de
// Situación Fiscal registrada en el SAT. No consume timbre.
import { handleCors } from "../_shared/cors.ts";
import { jsonResponse } from "../_shared/http.ts";
import { isUUID } from "../_shared/validate.ts";
import { sanitizeLegalName } from "../_shared/sanitizeLegalName.ts";
import { loadFacturapiConfigOutcome } from "../_shared/facturapi/client.ts";
import { validateTaxIdWithPac } from "../_shared/facturapi/validateTaxId.ts";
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
  sent: {
    tax_id: string;
    legal_name: string;
    tax_system: string;
    zip: string;
  };
}

export async function handleValidateReceptor(
  req: Request,
  deps: ValidateReceptorDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const json = (body: unknown, status: number) =>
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
    if (!auth.ok) {
      return json({ error: auth.message }, auth.status);
    }
    const supabase = auth.supabase;

    const body = await req.json().catch(() => null);
    const invoice_id = body?.invoice_id;
    if (!isUUID(invoice_id)) {
      return json({ error: "invoice_id must be UUID" }, 400);
    }

    let scopedOrgId: string | null = null;
    if (!auth.isServiceRole) {
      const callerOrg = await resolveCallerOrganization(supabase, auth.userId);
      if (!callerOrg.ok) {
        return json({ error: callerOrg.message }, callerOrg.status);
      }
      scopedOrgId = callerOrg.organizationId;
    }

    let invoiceQuery = supabase
      .from("invoices")
      .select(
        "id, organization_id, customer_id, customer_name, receptor_rfc, receptor_razon_social, receptor_regimen_fiscal, receptor_domicilio_fiscal_cp",
      )
      .eq("id", invoice_id);
    if (scopedOrgId) {
      invoiceQuery = invoiceQuery.eq("organization_id", scopedOrgId);
    }
    const { data: invoice, error: invErr } = await invoiceQuery.single();
    if (invErr || !invoice) {
      return json({ error: "Invoice not found" }, 404);
    }
    const inv = invoice as Record<string, unknown>;

    // Multiempresa · Fase 1: la organización SIEMPRE se deriva del servidor
    // (membresía del caller + organization_id de la factura leída en BD),
    // nunca del body de la petición. Rechazamos ANTES de leer secretos o
    // llamar al PAC.
    const orgRes = scopedOrgId !== null
      ? assertDocumentOrganization({
        callerOrganizationId: scopedOrgId,
        documentOrganizationId: inv.organization_id as
          | string
          | null
          | undefined,
      })
      : await resolveDocumentOrganization({
        admin: supabase,
        userId: auth.userId,
        isServiceRole: auth.isServiceRole,
        documentOrganizationId: inv.organization_id as
          | string
          | null
          | undefined,
      });
    if (!orgRes.ok) {
      return json({ error: orgRes.message }, orgRes.status);
    }
    diagnostics.organization(orgRes.organizationId);

    const cfgOutcome = await loadFacturapiConfigOutcome({
      admin: supabase,
      env: deps.env,
      organizationId: orgRes.organizationId,
    });
    if (!cfgOutcome.ok) {
      return json({ error: cfgOutcome.message }, cfgOutcome.status);
    }
    const { apiKey } = cfgOutcome;
    if (!apiKey) {
      return json(
        {
          error:
            `No hay una llave de Facturapi configurada para tu empresa (organization_id: ${orgRes.organizationId}).`,
        },
        400,
      );
    }

    const sent = {
      tax_id: String(inv.receptor_rfc || "").toUpperCase(),
      legal_name: sanitizeLegalName(
        String(inv.receptor_razon_social || inv.customer_name || ""),
      ),
      tax_system: String(inv.receptor_regimen_fiscal || ""),
      zip: String(inv.receptor_domicilio_fiscal_cp || ""),
    };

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

    if (sent.tax_id === "XAXX010101000") {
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

    // La llamada al PAC vive en `_shared/facturapi/validateTaxId.ts` y la
    // comparte la validación masiva de la cartera.
    const outcome = await validateTaxIdWithPac(sent, apiKey, deps.fetchImpl);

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
          error: `Facturapi validation error: ${outcome.status}`,
          detail: outcome.message,
          sent,
        },
        502,
      );
    }

    const result: ValidationResult = {
      is_valid: outcome.kind === "valid",
      errors: outcome.errors,
      sent,
    };

    return json(result, 200);
  } catch (err) {
    diagnostics.capture(err, 500);
    console.error("[validate-receptor-tax-info] unexpected failure");
    return json({ error: "Internal server error" }, 500);
  }
}
