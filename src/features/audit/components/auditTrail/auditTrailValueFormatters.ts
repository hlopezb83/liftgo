import { STAGE_LABELS, LOST_REASON_LABELS } from "@/features/crm";
import { MAINTENANCE_WORK_STATUS_LABELS } from "@/features/maintenance";
import { FUEL_LEVEL_LABELS } from "@/features/returns";
import { STATUS_LABELS, FUEL_TYPE_LABELS, ROLE_LABELS } from "@/lib/constants";
import { formatDateMty, formatDateTimeMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { translateTable } from "./auditTrailLabels";
import type { AuditLog } from "../../hooks/useAuditLogs";

const CURRENCY_FIELDS = new Set([
  "deal_value", "final_amount", "total", "subtotal", "tax_amount",
  "daily_rate", "weekly_rate", "monthly_rate", "cost", "estimated_cost",
  "actual_cost", "damage_cost", "deposit_amount", "amount", "balance",
  "paid_amount", "discount", "unit_price",
]);

const DATETIME_FIELDS = new Set([
  "created_at", "updated_at", "paid_at", "issued_at", "performed_at",
  "completed_at", "signed_at", "closed_at",
]);

const DATE_ONLY_FIELDS = new Set([
  "start_date", "end_date", "due_date", "scheduled_date", "payment_date",
  "valid_until", "last_billed_date",
]);

const CFDI_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  stamped: "Timbrada",
  cancelled: "Cancelada",
  cancellation_pending: "Cancelación pendiente",
  error: "Error",
};

const CANCELLATION_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  requested: "Solicitada",
  in_process: "En proceso",
  accepted: "Aceptada",
  rejected: "Rechazada",
  cancelled: "Cancelada",
};

const ENUM_LABEL_FIELDS: Record<string, Record<string, string>> = {
  stage: STAGE_LABELS,
  lost_reason: LOST_REASON_LABELS,
  status: STATUS_LABELS,
  return_status: STATUS_LABELS,
  condition: STATUS_LABELS,
  type: STATUS_LABELS,
  fuel_type: FUEL_TYPE_LABELS,
  fuel_level: FUEL_LEVEL_LABELS,
  service_type: MAINTENANCE_WORK_STATUS_LABELS,
  cfdi_status: CFDI_STATUS_LABELS,
  cancellation_status: CANCELLATION_STATUS_LABELS,
  // BL-R8-16: el campo role se veía como "administrativo" sin traducir.
  role: ROLE_LABELS,
};

function formatDateString(field: string, value: string): string | null {
  if (DATETIME_FIELDS.has(field) || /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return formatDateTimeMty(d);
  }
  if (DATE_ONLY_FIELDS.has(field) || /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return formatDateMty(value);
  }
  return null;
}

function formatStringValue(field: string, value: string): string {
  if (ENUM_LABEL_FIELDS[field]?.[value]) return ENUM_LABEL_FIELDS[field][value];
  const formattedDate = formatDateString(field, value);
  if (formattedDate) return formattedDate;
  return value.length > 80 ? `${value.slice(0, 80)}…` : value;
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";

  if (CURRENCY_FIELDS.has(field)) {
    const num = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(num)) return formatCurrency(num);
  }

  if (typeof value === "string") return formatStringValue(field, value);
  if (typeof value === "object") return "(estructura actualizada)";
  return String(value);
}

export function getRecordLabel(log: AuditLog): string {
  // v7.233.0 (P1-4b): la lista trae `label` pre-computado en el fetcher.
  // El detalle también lo recibe (lo hereda de la fila de lista); si no está,
  // recae al comportamiento previo usando old/new_data (detalle completo).
  if (log.label) return log.label;
  const data = (log.new_data || log.old_data) as Record<string, unknown> | null;
  if (!data) return log.record_id.slice(0, 8);
  const pick = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : undefined);
  const desc = pick("description");
  // BL-R8-16: profiles tiene `full_name` (no `name`); sin él caía al UUID
  // cortado. Como último recurso se muestra la tabla traducida + UUID corto
  // para que al menos se entienda el contexto.
  return pick("name") || pick("full_name") || pick("booking_number") || pick("contract_number") || pick("invoice_number") || pick("quote_number") || pick("delivery_number") || desc?.slice(0, 30)
    || `${translateTable(log.table_name)} ${log.record_id.slice(0, 8)}`;
}
