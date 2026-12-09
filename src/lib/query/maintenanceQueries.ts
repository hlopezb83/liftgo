import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { e2eVisibilityFilter, LIST_FETCH_LIMIT } from "@/lib/supabase/constants";

export type MaintenanceLog = Tables<"maintenance_logs">;

// v7.216.0 (C6): columnas explícitas.
const sel = (s: string): string => s;
const MAINTENANCE_LOG_COLUMNS = sel(
  "id, forklift_id, supplier_id, service_type, description, cost, manual_cost, " +
  "performed_at, performed_by, next_service_date, work_status, " +
  "deleted_at, deleted_by, created_at, updated_at",
);

export const maintenanceLogQueries = defineEntityQueries<"maintenance_logs", MaintenanceLog[], never>(
  "maintenance_logs",
  {
    list: (filter) => async () => {
      const forkliftId = filter?.forkliftId as string | undefined;
      // R5-A6: vista de archivados para poder restaurar OTs archivadas por error.
      const archived = filter?.archived === true;
      let q = supabase
        .from("maintenance_logs")
        .select(MAINTENANCE_LOG_COLUMNS)
        .or(e2eVisibilityFilter())
        .order("performed_at", { ascending: false })
        .limit(LIST_FETCH_LIMIT);
      q = archived ? q.not("deleted_at", "is", null) : q.is("deleted_at", null);
      if (forkliftId) q = q.eq("forklift_id", forkliftId);
      const { data, error } = await q.returns<MaintenanceLog[]>();
      if (error) throw error;
      return data;
    },
  },
);
