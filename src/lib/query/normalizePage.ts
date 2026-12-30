import type { PaginationState, SortingState } from "@tanstack/react-table";

export function normalizePage(
  { pageIndex, pageSize, sorting }: PaginationState & { sorting: SortingState },
  columns: ReadonlySet<string>,
) {
  const seen = new Set<string>();
  return {
    pageIndex: Number.isSafeInteger(pageIndex) ? Math.min(100000, Math.max(0, pageIndex)) : 0,
    pageSize: Number.isSafeInteger(pageSize) ? Math.min(100, Math.max(1, pageSize)) : 25,
    sorting: sorting.filter(({ id }) => {
      if (!columns.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    }).slice(0, 5),
  };
}
