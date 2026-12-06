import { supabase } from "@/integrations/supabase/client";
import { observeDatabaseRead } from "@/lib/observability/databaseReadContext";

/**
 * Fetches sidebar badge counts via the `get_sidebar_badge_counts` RPC.
 * Isolated in `src/lib/navigation` so `src/layouts` has no direct Supabase client imports.
 */
export async function fetchSidebarBadgeCounts<K extends string>(): Promise<Partial<Record<K, number>>> {
  const operation = "get_sidebar_badge_counts";
  const { data, error } = await observeDatabaseRead(operation, supabase.rpc(operation));
  if (error) throw error;
  return (data ?? {}) as Partial<Record<K, number>>;
}
