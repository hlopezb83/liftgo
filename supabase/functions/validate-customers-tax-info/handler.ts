// Validación masiva de la cartera de clientes contra la Constancia de
// Situación Fiscal del SAT (vía el endpoint de validación del PAC).
// No consume timbre. Sólo Admin / Administrativo.
import { handleCors } from "../_shared/cors.ts";
import { jsonResponse } from "../_shared/http.ts";
import { loadOrgFacturapiApiKey } from "../_shared/facturapi/receptorValidation.ts";
import {
  RFC_PUBLICO_GENERAL,
  type TaxIdValidationError,
} from "../_shared/facturapi/validateTaxId.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  authenticateWithDeps,
  type CallerLike,
} from "../_shared/authWithDeps.ts";
import { resolveCallerOrganization } from "../_shared/orgContext.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import {
  type CustomerRow,
  type OrganizationCustomerLink,
  type ValidateCustomersSummary,
  validateCustomerWithPac,
} from "./customerFields.ts";

export type { SupabaseLike };

const DEFAULT_LIMIT = 40;
const MAX_LIMIT = 150;

export interface ValidateCustomersDeps {
  createCallerClient: (authHeader: string) => CallerLike;
  createServiceClient: () => SupabaseLike;
  fetchImpl: typeof fetch;
  env: (k: string) => string | undefined;
  sleep?: (ms: number) => Promise<void>;
  diagnostics?: EdgeDiagnostics;
}

async function loadPendingCustomers(params: {
  supabase: SupabaseLike;
  organizationId: string;
  onlyPending: boolean;
  limit: number;
  diagnostics: ReturnType<typeof createRequestDiagnostics>;
}): Promise<
  | { ok: true; customers: CustomerRow[] }
  | { ok: false; status: number; message: string }
> {
  const { supabase, organizationId, onlyPending, limit, diagnostics } = params;
  let linksQuery = supabase
    .from("organization_customers")
    .select(
      "customer_id,alias,razon_social,rfc,regimen_fiscal,domicilio_fiscal_cp,sat_validation_status,sat_validated_at,updated_at,customers!inner(name,deleted_at)",
    )
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .is("customers.deleted_at", null)
    .not("rfc", "is", null)
    .neq("rfc", "")
    .neq("rfc", RFC_PUBLICO_GENERAL);
  if (onlyPending) {
    linksQuery = linksQuery.eq("sat_validation_status", "not_validated");
  }
  const { data: links, error: linksErr } = await linksQuery
    .order("sat_validated_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (linksErr) {
    diagnostics.capture(linksErr, 500);
    console.error(
      "[validate-customers-tax-info] organization_customers query failed",
    );
    return {
      ok: false,
      status: 500,
      message: "No se pudo leer la cartera de clientes",
    };
  }
  const orgLinks = (links ?? []) as OrganizationCustomerLink[];
  return {
    ok: true,
    customers: orgLinks.map((link) => ({
      id: link.customer_id,
      name: link.alias || link.customers.name,
      relation_updated_at: link.updated_at,
      rfc: link.rfc,
      razon_social: link.razon_social,
      regimen_fiscal: link.regimen_fiscal,
      domicilio_fiscal_cp: link.domicilio_fiscal_cp,
    })),
  };
}

async function persistCustomerValidation(params: {
  supabase: SupabaseLike;
  organizationId: string;
  customer: CustomerRow;
  status: "valid" | "mismatch" | "error";
  errors: TaxIdValidationError[];
  diagnostics: ReturnType<typeof createRequestDiagnostics>;
}): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const { supabase, organizationId, customer, status, errors, diagnostics } =
    params;
  const { data: saved, error: saveError } = await supabase
    .from("organization_customers")
    .update({
      sat_validation_status: status,
      sat_validated_at: new Date().toISOString(),
      sat_validation_errors: errors,
    })
    .eq("organization_id", organizationId)
    .eq("customer_id", customer.id)
    .eq("status", "active")
    .eq("updated_at", customer.relation_updated_at)
    .select("customer_id");
  if (saveError) {
    diagnostics.capture(saveError, 500);
    console.error("[validate-customers-tax-info] save failed");
    return {
      ok: false,
      status: 500,
      message: "No se pudo guardar la validación fiscal",
    };
  }
  if (!Array.isArray(saved) || saved.length !== 1) {
    return {
      ok: false,
      status: 409,
      message:
        "La ficha fiscal cambió durante la validación. Vuelve a intentarlo.",
    };
  }
  return { ok: true };
}

async function countRemainingPending(
  supabase: SupabaseLike,
  organizationId: string,
  diagnostics: ReturnType<typeof createRequestDiagnostics>,
): Promise<
  { ok: true; remaining: number } | {
    ok: false;
    status: number;
    message: string;
  }
> {
  const { count, error: countError } = await supabase
    .from("organization_customers")
    .select("customer_id, customers!inner(id)", {
      count: "exact",
      head: true,
    })
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .is("customers.deleted_at", null)
    .not("rfc", "is", null)
    .neq("rfc", "")
    .neq("rfc", RFC_PUBLICO_GENERAL)
    .eq("sat_validation_status", "not_validated");
  if (countError) {
    diagnostics.capture(countError, 500);
    console.error("[validate-customers-tax-info] remaining query failed");
    return {
      ok: false,
      status: 500,
      message: "No se pudo contar la cartera pendiente",
    };
  }
  return { ok: true, remaining: count ?? 0 };
}

export async function handleValidateCustomers(
  req: Request,
  deps: ValidateCustomersDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const json = (body: unknown, status: number) =>
    jsonResponse(req, body, { status });
  const sleep = deps.sleep ??
    ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const diagnostics = createRequestDiagnostics(deps.diagnostics);

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: (h) => deps.createCallerClient(h),
      createServiceClient: () => deps.createServiceClient(),
      allowedRoles: ["admin", "administrativo"],
      logTag: "[validate-customers-tax-info]",
      onAuthenticated: diagnostics.authenticated,
    });
    if (!auth.ok) return json({ error: auth.message }, auth.status);
    if (auth.isServiceRole) {
      return json({
        error:
          "Esta operación requiere una sesión de usuario con empresa asignada; no está disponible para procesos automáticos.",
      }, 403);
    }

    const orgRes = await resolveCallerOrganization(auth.supabase, auth.userId);
    if (!orgRes.ok) return json({ error: orgRes.message }, orgRes.status);
    const organizationId = orgRes.organizationId;
    diagnostics.organization(organizationId);

    const body = await req.json().catch(() => null);
    const rawLimit = Number(body?.limit ?? DEFAULT_LIMIT);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
      : DEFAULT_LIMIT;

    const cfg = await loadOrgFacturapiApiKey({
      admin: auth.supabase,
      env: deps.env,
      organizationId,
    });
    if (!cfg.ok) return json({ error: cfg.message }, cfg.status);

    const loaded = await loadPendingCustomers({
      supabase: auth.supabase,
      organizationId,
      onlyPending: body?.only_pending === true,
      limit,
      diagnostics,
    });
    if (!loaded.ok) return json({ error: loaded.message }, loaded.status);

    const summary: ValidateCustomersSummary = {
      processed: 0,
      valid: 0,
      mismatch: 0,
      error: 0,
      remaining: 0,
      results: [],
    };
    if (loaded.customers.length === 0) return json(summary, 200);

    for (const c of loaded.customers) {
      const outcome = await diagnostics.withJob(
        {
          organizationId,
          userId: auth.userId,
          role: auth.role ?? undefined,
        },
        async () => {
          const { status, errors } = await validateCustomerWithPac({
            customer: c,
            apiKey: cfg.apiKey,
            fetchImpl: deps.fetchImpl,
            diagnostics,
            sleep,
          });
          const saved = await persistCustomerValidation({
            supabase: auth.supabase,
            organizationId,
            customer: c,
            status,
            errors,
            diagnostics,
          });
          return { status, errors, saved };
        },
      );
      if (!outcome.saved.ok) {
        return json({ error: outcome.saved.message }, outcome.saved.status);
      }

      summary.processed += 1;
      summary[outcome.status] += 1;
      summary.results.push({
        customer_id: c.id,
        name: c.razon_social || c.name,
        status: outcome.status,
        errors: outcome.errors,
      });
    }

    const rem = await countRemainingPending(
      auth.supabase,
      organizationId,
      diagnostics,
    );
    if (!rem.ok) return json({ error: rem.message }, rem.status);
    summary.remaining = rem.remaining;
    return json(summary, 200);
  } catch (err) {
    diagnostics.capture(err, 500);
    console.error("[validate-customers-tax-info] unexpected failure");
    return jsonResponse(req, { error: "Internal server error" }, {
      status: 500,
    });
  }
}
