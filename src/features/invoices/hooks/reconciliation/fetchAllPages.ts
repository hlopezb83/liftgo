import { fetchAllPages as fetchSupabasePages } from "@/lib/supabase/fetchAllPages";

type PageResult<T> = {
  data: readonly T[] | null;
  error: unknown | null;
};

export function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<PageResult<T>>,
  pageSize: number,
): Promise<T[]> {
  return fetchSupabasePages(fetchPage, { pageSize });
}
