import { useQuery } from "@tanstack/react-query";
import { auditLogDetailQueries } from "../lib/queryKeys";

/**
 * Fetches full audit log details (including old_data/new_data) on demand when a dialog opens.
 */
export function useAuditLogDetail(id?: string) {
  return useQuery({
    ...auditLogDetailQueries.list({ id: id ?? "" }),
    enabled: Boolean(id),
  });
}
