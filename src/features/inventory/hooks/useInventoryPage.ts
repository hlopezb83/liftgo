import { queryOptions, useQuery } from "@tanstack/react-query";
import { useOrganizationContext } from "@/contexts/OrganizationContext";
import { normalizePage } from "@/lib/query/normalizePage";
import { callInventoryPageRpc, parseInventoryPage } from "../lib/inventoryPageRpc";
import { partInventoryKeys } from "../lib/queryKeys";
import type { PaginationState, SortingState } from "@tanstack/react-table";

export interface InventoryPageFilters extends PaginationState {
  search: string;
  category: string;
  lowStockOnly?: boolean;
  /** Maintenance picker: requires Mantenimiento/full and positive stock. */
  maintenanceStockOnly?: boolean;
  sorting: SortingState;
}

const SORT_COLUMNS = new Set(["sku", "name", "category", "unit_cost", "stock_quantity"]);


function normalizeFilters(filters: InventoryPageFilters): InventoryPageFilters {
  return {
    search: filters.search.trim(),
    category: filters.category || "all",
    lowStockOnly: filters.lowStockOnly === true,
    maintenanceStockOnly: filters.maintenanceStockOnly === true,
    ...normalizePage(filters, SORT_COLUMNS),
  };
}

export function inventoryPageQueryOptions(organizationId: string | undefined, input: InventoryPageFilters, identity?: string | null) {
  const filters = normalizeFilters(input);
  return queryOptions({
    queryKey: partInventoryKeys.byFilter({ scope: "page", organizationId, ...filters, ...(identity ? { identity } : {}) }),
    enabled: !!organizationId,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!organizationId) throw new Error("No se pudo verificar la empresa.");
      const { data, error } = await callInventoryPageRpc({
        p_expected_organization_id: organizationId,
        p_search: filters.search || null,
        p_category: filters.category,
        p_page: filters.pageIndex,
        p_page_size: filters.pageSize,
        p_sort: filters.sorting,
        ...(filters.maintenanceStockOnly
          ? { p_maintenance_stock: true as const, p_low_stock: filters.lowStockOnly === true }
          : filters.lowStockOnly ? { p_low_stock: true as const } : {}),
      }, signal);
      if (error) throw error;
      return parseInventoryPage(data, filters.pageIndex, filters.pageSize, organizationId, filters.lowStockOnly, filters.maintenanceStockOnly);
    },
  });
}

/** Dedicated list contract; maintenance/catalog consumers remain unchanged. */
export function useInventoryPage(filters: InventoryPageFilters) {
  const organization = useOrganizationContext();
  const query = useQuery(inventoryPageQueryOptions(
    organization.status === "ready" ? organization.organizationId : undefined,
    filters,
  ));
  return {
    ...query,
    isLoading: organization.status === "loading" || query.isLoading,
    isError: (organization.status !== "ready" && organization.status !== "loading") || query.isError,
  };
}
