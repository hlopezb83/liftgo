import { useQuery } from "@tanstack/react-query";
import { activityFeedQueries, type ActivityFilters } from "../lib/activityFeedQueries";

export type { ActivityFilters };

export function useActivityFeed(limit = 50, filters: ActivityFilters = {}) {
  return useQuery(activityFeedQueries.list({ limit, filters }));
}
