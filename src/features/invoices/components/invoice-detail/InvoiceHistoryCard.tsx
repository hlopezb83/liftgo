import { EntityAuditHistoryCard, translateField, useAuditLogs, type AuditLog } from "@/features/audit";
import { formatDateTimeMty } from "@/lib/format/dateFormats";

interface Props {
  invoiceId: string;
}

const HIDDEN_LONG_FIELDS = new Set(["cfdi_xml", "line_items", "facturapi_invoice_id"]);

/** R13-P2-07: dos valores son "iguales" si ambos están vacíos o coinciden. */
function isSameValue(oldV: unknown, newV: unknown): boolean {
  const norm = (v: unknown) => (v === null || v === undefined || v === "" ? "" : JSON.stringify(v));
  return norm(oldV) === norm(newV);
}

function summarizeChanges(log: AuditLog): string[] {
  if (log.action === "INSERT") return ["Factura creada"];
  if (log.action === "DELETE") return ["Factura eliminada"];
  const fields = log.changed_fields || [];
  if (fields.length === 0) return ["Sin cambios detectables"];
  const changes = fields
    .filter((f) => f !== "updated_at")
    // R13-P2-07: omitir campos sin cambio real (renglones "— → —").
    .filter((f) => HIDDEN_LONG_FIELDS.has(f) || !isSameValue(log.old_data?.[f], log.new_data?.[f]))
    .map((f) => {
      if (HIDDEN_LONG_FIELDS.has(f)) return `${translateField(f)}: actualizado`;
      const oldV = log.old_data?.[f];
      const newV = log.new_data?.[f];
      const fmt = (v: unknown) => {
        if (v === null || v === undefined || v === "") return "—";
        if (typeof v === "object") return "(actualizado)";
        return String(v);
      };
      return `${translateField(f)}: ${fmt(oldV)} → ${fmt(newV)}`;
    });
  return changes.length > 0 ? changes : ["Sin cambios detectables"];
}

export function InvoiceHistoryCard({ invoiceId }: Props) {
  const query = useAuditLogs({ table_name: "invoices", record_id: invoiceId });

  return (
    <EntityAuditHistoryCard
      query={query}
      errorEntity="el historial de la factura"
      summarizeChanges={summarizeChanges}
      formatDate={formatDateTimeMty}
    />
  );
}
