import { ReactNode, useState } from "react";
import type { LiftgoTable, TableRowAction } from "@/components/dataTable/v2/types";
import { type LucideIcon } from "@/components/icons";
import { ActiveFilterSummary } from "@/components/layout/listPage/ActiveFilterSummary";
import { focusListControls } from "@/components/layout/listPage/focusListControls";
import { ListPageBody } from "@/components/layout/listPage/ListPageBody";
import { ListPageControls } from "@/components/layout/listPage/ListPageControls";
import { type LoadMoreProps } from "@/components/layout/listPage/LoadMoreFooter";
import { PullToRefreshIndicator } from "@/components/layout/listPage/PullToRefreshIndicator";
import { useListPagePullToRefresh } from "@/components/layout/listPage/useListPagePullToRefresh";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { useIsMobile, useIsTabletOrBelow } from "@/hooks/use-mobile";

interface ListPageLayoutProps<T extends { id?: string }> {
  title: string;
  subtitle?: string;
  totalCount?: number;
  /** La tabla aún tiene páginas por cargar; el conteo es un mínimo conocido. */
  hasMoreRows?: boolean;
  /** Conteo total remoto de una página server-side. */
  rowCount?: number;
  actions?: ReactNode;
  /** Acciones secundarias junto a la acción primaria y los filtros en móvil. */
  mobileActions?: ReactNode;
  /** Sustituye actions en móvil; permanece en el flujo, antes de la lista. */
  mobilePrimaryAction?: ReactNode;
  /** Búsqueda visible también en móvil, fuera del panel de filtros. */
  search?: ReactNode;
  /** Separa búsqueda y facetas en escritorio; opt-in por listado. */
  stackedControls?: boolean;
  filters?: ReactNode;
  /** Resumen visible de las facetas aplicadas, también fuera del panel móvil. */
  activeFilterLabels?: string[];
  /**
   * N-01: aviso persistente (p.ej. truncamiento de lista). Se renderiza entre
   * el encabezado y los filtros, FUERA del Sheet de filtros móvil, para que
   * sea visible en todos los viewports.
   */
  notice?: ReactNode;
  isLoading: boolean;
  /** UX-A1: si la query falla, renderizamos ErrorState en vez de EmptyState. */
  isError?: boolean;
  /** Error original de la query para diagnóstico en ErrorState. */
  error?: unknown;
  /** UX-A1: callback para el botón Reintentar del ErrorState. */
  onRetry?: () => void;
  emptyMessage?: string;
  emptyIcon?: LucideIcon;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  /** UX-M6: si hay filtros activos y la lista está vacía, se muestra copy alterno + "Limpiar filtros". */
  hasActiveFilters?: boolean;
  /** UX-M6: callback para limpiar filtros desde el EmptyState. */
  onClearFilters?: () => void;

  /**
   * Instancia de tabla TanStack (usar `useLiftgoTable`).
   * Se renderiza con `DataTableV2` y `DataTablePaginationV2`.
   */
  table?: LiftgoTable<T>;
  /** Click handler para filas (modo tabla). */
  onRowClick?: (item: T) => void;
  rowAction?: TableRowAction<T>;
  /** Handler opcional para prefetch de detalle al hacer hover en fila. */
  onRowPrefetch?: (item: T) => unknown;
  /** Si se provee, en mobile/tablet se renderiza como tarjetas en lugar de tabla. */
  mobileCardRender?: (item: T) => ReactNode;
  /** Extractor de key para mobile cards. Default: (item).id */
  mobileKeyExtractor?: (item: T) => string;
  customContent?: ReactNode;
  skeletonColumns?: number;
  /** Callback para pull-to-refresh en móvil. Debe devolver una promesa. */
  onRefresh?: () => Promise<unknown> | void;
  /** Slot opcional para paginación por cursor (botón "Cargar más"). */
  loadMore?: LoadMoreProps;
}

export function ListPageLayout<T extends { id?: string }>({
  title,
  subtitle,
  totalCount,
  hasMoreRows = false,
  rowCount,
  actions,
  mobileActions,
  mobilePrimaryAction,
  search,
  stackedControls = false,
  filters,
  activeFilterLabels,
  notice,
  isLoading,
  isError = false,
  error,
  onRetry,
  // V1-F5: copy unificado con DataTableV2/EmptyRow/búsqueda global ("Sin resultados").
  emptyMessage = "Sin resultados",
  emptyIcon,
  emptyActionLabel,
  onEmptyAction,
  hasActiveFilters = false,
  onClearFilters,
  table,
  onRowClick,
  rowAction,
  onRowPrefetch,
  mobileCardRender,
  mobileKeyExtractor,
  customContent,
  skeletonColumns,
  onRefresh,
  loadMore,
}: ListPageLayoutProps<T>) {
  const isMobile = useIsMobile();
  const isTabletOrBelow = useIsTabletOrBelow();
  const showMobileCards = isTabletOrBelow && !!mobileCardRender;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { sentinelRef, pullDistance, isRefreshing, ready, indicatorVisible } =
    useListPagePullToRefresh(isMobile, onRefresh);

  const effectiveItems = listPageItems(table, customContent);
  const showEmpty = !isLoading && effectiveItems.length === 0;
  const visibleActions = isMobile ? (mobilePrimaryAction ?? actions) : actions;

  return (
    <PageTransition>
      <div
        ref={sentinelRef}
        role={activeFilterLabels ? "region" : undefined}
        aria-label={activeFilterLabels ? `${title}: controles y resultados` : undefined}
        tabIndex={activeFilterLabels ? -1 : undefined}
        className="p-4 sm:p-6 space-y-6"
      >
        <PullToRefreshIndicator
          visible={indicatorVisible}
          pullDistance={pullDistance}
          isRefreshing={isRefreshing}
          ready={ready}
        />
        <PageHeader
          title={title}
          subtitle={buildSubtitle(subtitle, totalCount, isLoading, isError)}
          action={isMobile ? undefined : visibleActions}
        />
        {notice}
        <ListPageControls
          isMobile={isMobile}
          actions={isMobile ? visibleActions : undefined}
          mobileActions={mobileActions}
          search={search}
          stacked={stackedControls}
          filters={filters}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterLabels?.length}
          onClearFilters={onClearFilters}
          filtersOpen={filtersOpen}
          onFiltersOpenChange={setFiltersOpen}
        />
        <ActiveFilterSummary labels={activeFilterLabels} onClear={onClearFilters} onCleared={() => focusListControls(sentinelRef.current)} />
        <ListPageBody
          hasMoreRows={hasMoreRows}
          rowCount={rowCount}
          customContent={customContent}
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={onRetry}
          showEmpty={showEmpty}
          showMobileCards={showMobileCards}
          items={effectiveItems}
          table={table}
          emptyMessage={emptyMessage}
          emptyIcon={emptyIcon}
          emptyActionLabel={emptyActionLabel}
          onEmptyAction={onEmptyAction}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={onClearFilters}
          onRowClick={onRowClick}
          rowAction={rowAction}
          onRowPrefetch={onRowPrefetch}
          mobileCardRender={mobileCardRender}
          mobileKeyExtractor={mobileKeyExtractor}
          skeletonColumns={skeletonColumns}
          loadMore={loadMore}
        />
      </div>
    </PageTransition>
  );
}

function listPageItems<T extends { id?: string }>(table: LiftgoTable<T> | undefined, customContent: ReactNode): T[] {
  if (!table) return [];
  const rows = customContent ? table.getFilteredRowModel().rows : table.getRowModel().rows;
  return rows.map((row) => row.original);
}

function buildSubtitle(subtitle: string | undefined, totalCount: number | undefined, isLoading: boolean, isError: boolean): string | undefined {
  if (isError || (!isLoading && totalCount === undefined)) return subtitle;
  const suffix = isLoading ? "Cargando…" : `${totalCount} resultado${totalCount !== 1 ? "s" : ""}`;
  return subtitle ? `${subtitle} — ${suffix}` : suffix;
}
