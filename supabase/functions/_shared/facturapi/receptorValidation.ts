import { loadFacturapiConfigOutcome } from "./client.ts";
import { sanitizeLegalName } from "../sanitizeLegalName.ts";
import type { SupabaseLike } from "../types.ts";

export interface ReceptorTaxPayload {
  tax_id: string;
  legal_name: string;
  tax_system: string;
  zip: string;
}

export function buildReceptorTaxPayload(input: {
  rfc: unknown;
  razonSocial: unknown;
  fallbackName?: unknown;
  regimenFiscal: unknown;
  codigoPostal: unknown;
}): ReceptorTaxPayload {
  return {
    tax_id: String(input.rfc || "").trim().toUpperCase(),
    legal_name: sanitizeLegalName(
      String(input.razonSocial || input.fallbackName || ""),
    ),
    tax_system: String(input.regimenFiscal || "").trim(),
    zip: String(input.codigoPostal || "").trim(),
  };
}

export async function loadOrgFacturapiApiKey(params: {
  admin: SupabaseLike;
  env: (k: string) => string | undefined;
  organizationId: string;
}): Promise<
  | { ok: true; apiKey: string }
  | { ok: false; status: number; message: string }
> {
  const outcome = await loadFacturapiConfigOutcome(params);
  if (!outcome.ok) {
    return { ok: false, status: outcome.status, message: outcome.message };
  }
  if (!outcome.apiKey) {
    return {
      ok: false,
      status: 400,
      message:
        `No hay una llave de Facturapi configurada para tu empresa (organization_id: ${params.organizationId}).`,
    };
  }
  return { ok: true, apiKey: outcome.apiKey };
}
