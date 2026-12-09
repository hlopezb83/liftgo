import { useQuery } from "@tanstack/react-query";
import { maintenanceLogQueries, type MaintenanceLog } from "@/lib/query/maintenanceQueries";

export { maintenanceLogQueries, type MaintenanceLog };

export function useMaintenanceLogs(forkliftId?: string, archived = false) {
  return useQuery(maintenanceLogQueries.list({ forkliftId: forkliftId ?? null, archived }));
}
