/**
 * Query key factory para la feature `fleet` (montacargas, modelos, choferes, seguros).
 * Usar en todos los hooks nuevos.
 */
import { createEntityKeys } from "@/lib/query/createEntityKeys";

export {
  fleetKeys,
  forkliftKeys,
  quoteAssignedForkliftKeys,
  statusLogKeys,
} from "@/lib/query/entityKeys";

export const equipmentModelKeys = {
  all: ["equipment_models"] as const,
  list: () => [...equipmentModelKeys.all, "list"] as const,
  catalog: () => [...equipmentModelKeys.all, "global-catalog"] as const,
  detail: (id: string) => [...equipmentModelKeys.all, "detail", id] as const,
} as const;

export const driverKeys = {
  all: ["drivers"] as const,
  list: () => [...driverKeys.all, "list"] as const,
} as const;

export const insuranceAlertsKeys = createEntityKeys("insurance-alerts");
