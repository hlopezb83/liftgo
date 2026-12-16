import { LIST_PAGE_LIMIT } from "./constants";

type PageResult<T> = {
  data: readonly T[] | null;
  error: unknown | null;
};

interface FetchAllPagesOptions<T = unknown> {
  pageSize?: number;
  signal?: AbortSignal;
  onPage?: (page: readonly T[]) => void;
}

export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  options: FetchAllPagesOptions<T> = {},
): Promise<T[]> {
  const pageSize = options.pageSize ?? LIST_PAGE_LIMIT;
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError("pageSize must be a positive integer.");
  }

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    options.signal?.throwIfAborted();
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    options.signal?.throwIfAborted();
    if (error) throw error;

    const page = data ?? [];
    if (page.length > pageSize) {
      throw new Error("The page query returned more rows than requested.");
    }

    options.onPage?.(page);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
