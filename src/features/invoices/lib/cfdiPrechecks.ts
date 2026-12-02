import type { Tables } from "@/integrations/supabase/types";

// PostgREST sólo incluye el campo calculado al pedirlo explícitamente.
export type InvoiceForStamping = Omit<Tables<"invoices">,
  | "invoice_occupies_booking_period"
  | "extension_invoice_is_definitively_cancelled"
  | "extension_invoice_is_issued"
  | "quote_charge_invoice_active"
>;

/**
 * Reglas mínimas que Facturapi exige para timbrar un CFDI 4.0.
 * Si falta cualquiera de estos campos, la petición se rechaza con error CFDI40xxx
 * y consume un intento sin generar el comprobante.
 */
const RECEPTOR_FIELDS: Array<{ key: keyof InvoiceForStamping; label: string }> = [
  { key: "receptor_rfc", label: "RFC del receptor" },
  { key: "receptor_razon_social", label: "Razón social del receptor" },
  { key: "receptor_regimen_fiscal", label: "Régimen fiscal del receptor" },
  { key: "receptor_domicilio_fiscal_cp", label: "Código postal del receptor" },
];

const CFDI_FIELDS: Array<{ key: keyof InvoiceForStamping; label: string }> = [
  { key: "uso_cfdi", label: "Uso CFDI" },
  { key: "forma_pago", label: "Forma de pago" },
  { key: "metodo_pago", label: "Método de pago" },
];

export function getMissingStampFields(invoice: InvoiceForStamping): string[] {
  const missing: string[] = [];
  for (const f of [...RECEPTOR_FIELDS, ...CFDI_FIELDS]) {
    const value = invoice[f.key];
    if (value === null || value === undefined || String(value).trim() === "") {
      missing.push(f.label);
    }
  }
  // Reglas adicionales para Público en General (CFDI 4.0 — Información Global)
  const rfc = (invoice.receptor_rfc || "").toUpperCase();
  if (rfc === "XAXX010101000") {
    if (!invoice.global_periodicity) missing.push("Periodicidad (Info. Global)");
    if (!invoice.global_months) missing.push("Meses (Info. Global)");
    if (!invoice.global_year) missing.push("Año (Info. Global)");
  }
  return missing;
}

