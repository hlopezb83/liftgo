export {
  LOST_REASON_LABELS,
  LOST_REASONS,
  STAGE_LABELS,
} from "@/lib/constants";

export const ACTIVE_STAGES = [
  { key: "nuevo_prospecto", label: "Nuevo Prospecto", color: "hsl(var(--crm-stage-new))" },
  { key: "contactado", label: "Contactado", color: "hsl(var(--crm-stage-contacted))" },
  { key: "cotizacion_enviada", label: "Cotización Enviada", color: "hsl(var(--crm-stage-quoted))" },
  { key: "negociacion", label: "Negociación", color: "hsl(var(--crm-stage-negotiating))" },
] as const;

export const VALUE_RANGE_OPTIONS = [
  { value: "all", label: "Cualquier valor" },
  { value: "lt100k", label: "< $100k" },
  { value: "100k-500k", label: "$100k–$500k" },
  { value: "gt500k", label: "> $500k" },
] as const;

export const AGE_RANGE_OPTIONS = [
  { value: "all", label: "Cualquier antigüedad" },
  { value: "week", label: "Esta semana" },
  { value: "month", label: "Este mes" },
  { value: "stale", label: "> 30 días" },
] as const;
