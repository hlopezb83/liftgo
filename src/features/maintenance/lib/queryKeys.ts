/**
 * Query key factories para la feature `maintenance`.
 */
import { createEntityKeys } from "@/lib/query/createEntityKeys";
export { maintenanceLogKeys } from "@/lib/query/entityKeys";

export const mechanicKeys = createEntityKeys("mechanics");
export const maintenancePolicyKeys = createEntityKeys("maintenance_policies");
