import { Constants } from "@/integrations/supabase/types";
import type { AppRole } from "@/lib/domain/roles";

const APP_ROLES = Constants.public.Enums.app_role;
export const STAFF_ROLES = APP_ROLES.filter((r): r is Exclude<AppRole, "customer"> => r !== "customer");

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  administrativo: "Administrativo",
  dispatcher: "Despachador",
  mechanic: "Mecánico",
  auditor: "Auditor",
  ventas: "Ventas",
  customer: "Cliente",
};

export const ROLE_COLORS: Record<AppRole, string> = {
  admin: "bg-destructive text-destructive-foreground",
  administrativo: "bg-info text-info-foreground",
  dispatcher: "bg-warning text-warning-foreground",
  mechanic: "bg-success text-success-foreground",
  auditor: "bg-chart-5 text-primary-foreground",
  ventas: "bg-chart-2 text-primary-foreground",
  customer: "bg-muted text-muted-foreground",
};

export const FORKLIFT_STATUSES = ["available", "rented", "maintenance", "retired", "sold"] as const;
export type ForkliftStatus = typeof FORKLIFT_STATUSES[number];

export const BOOKING_STATUSES = ["confirmed", "completed", "cancelled"] as const;
export type BookingStatus = typeof BOOKING_STATUSES[number];

export const FORKLIFT_STATUS = {
  available: "available",
  rented: "rented",
  maintenance: "maintenance",
  retired: "retired",
  sold: "sold",
} as const satisfies Record<ForkliftStatus, ForkliftStatus>;

export const BOOKING_STATUS = {
  confirmed: "confirmed",
  completed: "completed",
  cancelled: "cancelled",
} as const satisfies Record<BookingStatus, BookingStatus>;

export const FUEL_TYPES = ["Diesel", "Electric", "LPG"] as const;
export const SERVICE_TYPES = [
  "Inspección de Rutina", "Cambio de Aceite", "Servicio de Batería", "Reemplazo de Llantas",
  "Reparación Hidráulica", "Servicio de Frenos", "Reparación Eléctrica", "Póliza de Mantenimiento", "Otro",
] as const;

// R7-FE-07d (N7-UX-07): el seed histórico grabó tipos en minúscula y sin
// acentos ("preventivo", "inspeccion"). Etiqueta de exhibición; no migra datos.
const LEGACY_SERVICE_TYPE_LABELS: Record<string, string> = {
  preventivo: "Preventivo",
  correctivo: "Correctivo",
  inspeccion: "Inspección",
};
export const serviceTypeLabel = (serviceType: string | null | undefined): string => {
  if (!serviceType) return "—";
  return LEGACY_SERVICE_TYPE_LABELS[serviceType] ?? serviceType;
};

export const FUEL_TYPE_LABELS: Record<string, string> = {
  Diesel: "Diésel",
  diesel: "Diésel",
  Electric: "Eléctrico",
  electric: "Eléctrico",
  LPG: "Gas LP / Gasolina",
  lpg: "Gas LP / Gasolina",
};

export function fuelTypeLabel(fuel: string | null | undefined): string {
  if (!fuel) return "—";
  return FUEL_TYPE_LABELS[fuel] ?? FUEL_TYPE_LABELS[fuel.toLowerCase()] ?? fuel;
}

export const STATUS_LABELS: Record<string, string> = {
  all: "Todos",
  available: "Disponible",
  rented: "Rentado",
  maintenance: "Mantenimiento",
  retired: "Retirado",
  draft: "Borrador",
  sent: "Sin pagar",
  issued: "Emitida", // R10 Bloque 12.11
  paid: "Pagado",
  overdue: "Vencido",
  confirmed: "Confirmado",
  accepted: "Aceptado",
  converted: "Convertida",
  expired: "Expirado",
  completed: "Completado",
  reported: "Reportado",
  in_repair: "En Reparación",
  repaired: "Reparado",
  invoiced: "Facturado",

  good: "Bueno",
  minor_damage: "Daño Menor",
  major_damage: "Daño Mayor",
  needs_repair: "Necesita Reparación",
  active: "Activo",
  inactive: "Inactivo",
  sold: "Vendido",
  rental: "Renta",
  sale: "Venta",
  signed: "Firmado",
  cancelled: "Cancelado",
  partial: "Parcial",
  scheduled: "Programado",
  pending: "Pendiente",
  delivery: "Entrega",
  pickup: "Recolección",
  INSERT: "Creación",
  UPDATE: "Actualización",
  DELETE: "Eliminación",
  // v7.217.0 (C11.6): labels unificados de feedback + REP para StatusBadge.
  new: "Nuevo",
  triage: "Triage",
  in_progress: "En progreso",
  resolved: "Resuelto",
  closed: "Cerrado",
  rejected: "Rechazado",
  duplicate: "Duplicado",
  stamped: "Timbrado",
  error: "Error",
  rep_none: "Sin REP",
  // Oleada 1 (A-1): estados que hoy se ven crudos en inglés
  out_of_service: "Fuera de servicio",
  preventive: "Preventivo",
  corrective: "Correctivo",
  inspection: "Inspección",
  in_transit: "En tránsito",
  damaged: "Dañado",
  maintenance_required: "Requiere mantenimiento",
};

export const LOST_REASONS = [
  { value: "precio", label: "Precio" },
  { value: "competencia", label: "Competencia" },
  { value: "timing", label: "Timing" },
  { value: "sin_presupuesto", label: "Sin presupuesto" },
  { value: "no_responde", label: "No responde" },
  { value: "otro", label: "Otro" },
] as const;

export const LOST_REASON_LABELS: Record<string, string> = Object.fromEntries(
  LOST_REASONS.map((r) => [r.value, r.label]),
);

export const STAGE_LABELS: Record<string, string> = {
  nuevo_prospecto: "Nuevo Prospecto",
  contactado: "Contactado",
  cotizacion_enviada: "Cotización Enviada",
  negociacion: "Negociación",
  cerrado_ganado: "Cerrado Ganado",
  cerrado_perdido: "Cerrado Perdido",
};

export const MAINTENANCE_WORK_STATUS_LABELS: Record<string, string> = {
  scheduled: "Programado",
  pending: "Pendiente",
  in_progress: "En Progreso",
  waiting_parts: "Esperando Refacciones",
  completed: "Completado",
};

export const FUEL_LEVEL_LABELS: Record<string, string> = {
  Full: "Lleno",
  "3/4": "3/4",
  "1/2": "1/2",
  "1/4": "1/4",
  Empty: "Vacío",
};
