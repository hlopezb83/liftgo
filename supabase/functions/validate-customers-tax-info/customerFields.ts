import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { buildReceptorTaxPayload } from "../_shared/facturapi/receptorValidation.ts";
import {
  type TaxIdValidationError,
  validateTaxIdWithPac,
} from "../_shared/facturapi/validateTaxId.ts";

const DELAY_MS = 150;

export interface CustomerRow {
  id: string;
  name: string;
  relation_updated_at: string;
  rfc: string | null;
  razon_social: string | null;
  regimen_fiscal: string | null;
  domicilio_fiscal_cp: string | null;
}

export interface OrganizationCustomerLink {
  customer_id: string;
  alias: string | null;
  customers: { name: string };
  razon_social: string | null;
  rfc: string | null;
  regimen_fiscal: string | null;
  domicilio_fiscal_cp: string | null;
  sat_validation_status: string;
  sat_validated_at: string | null;
  updated_at: string;
}

export interface ValidateCustomersSummary {
  processed: number;
  valid: number;
  mismatch: number;
  error: number;
  remaining: number;
  results: Array<{
    customer_id: string;
    name: string;
    status: "valid" | "mismatch" | "error";
    errors: TaxIdValidationError[];
  }>;
}

/** Validación local antes de consultar al PAC; no necesita BD ni diagnóstico. */
function missingFieldErrors(c: CustomerRow): TaxIdValidationError[] {
  const out: TaxIdValidationError[] = [];
  if (!c.rfc?.trim()) out.push({ path: "rfc", message: "Falta el RFC" });
  if (!(c.razon_social?.trim() || c.name?.trim())) {
    out.push({ path: "razon_social", message: "Falta la razón social" });
  }
  if (!c.regimen_fiscal?.trim()) {
    out.push({ path: "regimen_fiscal", message: "Falta el régimen fiscal" });
  }
  if (!c.domicilio_fiscal_cp?.trim()) {
    out.push({ path: "domicilio_fiscal_cp", message: "Falta el C.P. fiscal" });
  }
  return out;
}

export async function validateCustomerWithPac(params: {
  customer: CustomerRow;
  apiKey: string;
  fetchImpl: typeof fetch;
  diagnostics: ReturnType<typeof createRequestDiagnostics>;
  sleep: (ms: number) => Promise<void>;
}): Promise<{
  status: "valid" | "mismatch" | "error";
  errors: TaxIdValidationError[];
}> {
  const { customer: c, apiKey, fetchImpl, diagnostics, sleep } = params;
  const missing = missingFieldErrors(c);
  if (missing.length > 0) return { status: "error", errors: missing };

  const outcome = await validateTaxIdWithPac(
    buildReceptorTaxPayload({
      rfc: c.rfc,
      razonSocial: c.razon_social,
      fallbackName: c.name,
      regimenFiscal: c.regimen_fiscal,
      codigoPostal: c.domicilio_fiscal_cp,
    }),
    apiKey,
    fetchImpl,
  );
  await sleep(DELAY_MS);

  if (outcome.kind === "valid") return { status: "valid", errors: [] };
  if (outcome.kind === "mismatch") {
    return { status: "mismatch", errors: outcome.errors };
  }
  if (outcome.kind === "timeout") {
    diagnostics.capture(new Error("PAC validation timed out"), 504);
    return {
      status: "error",
      errors: [{ path: "", message: outcome.message, code: "TIMEOUT" }],
    };
  }
  diagnostics.capture(new Error("PAC validation request failed"), 502);
  return {
    status: "error",
    errors: [{
      path: "",
      message: `El PAC respondió ${outcome.status}`,
      code: "PAC_ERROR",
    }],
  };
}
