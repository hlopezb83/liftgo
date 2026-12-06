export const INSPECTION_CONDITIONS = ["good", "minor_damage", "major_damage", "needs_repair"] as const;

export const FUEL_LEVELS = ["Full", "3/4", "1/2", "1/4", "Empty"] as const;

export const FUEL_LEVEL_LABELS: Record<string, string> = {
  Full: "Lleno",
  "3/4": "3/4",
  "1/2": "1/2",
  "1/4": "1/4",
  Empty: "Vacío",
};
