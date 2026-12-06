export const MAINTENANCE_WORK_STATUSES = ["pending", "in_progress", "waiting_parts", "completed"] as const;

export const MAINTENANCE_WORK_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  in_progress: "En Progreso",
  waiting_parts: "Esperando Refacciones",
  completed: "Completado",
};
