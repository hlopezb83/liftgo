import { useMemo } from "react";
import { useLiftgoTable } from "@/components/dataTable/v2";
import { FiltersToolbar } from "@/components/filters/FiltersToolbar";
import { Forklift as ForkliftIcon } from "@/components/icons";
import { ListPageLayout } from "@/components/layout/ListPageLayout";
import { Button } from "@/components/ui/button";
import { usePageActions } from "@/contexts/pageActions";
import { useTableFilters } from "@/hooks/filters/useTableFilters";
import { useTableViewState } from "@/hooks/filters/useTableViewState";
import { useHasModuleAccess } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { FORKLIFT_STATUSES, fuelTypeLabel, STATUS_LABELS } from "@/lib/constants";
import { exportToCsv } from "@/lib/exportCsv";
import { LIST_PAGE_LIMIT } from "@/lib/supabase/constants";
import { notifyError } from "@/lib/ui/appFeedback";
import { EquipmentAvailabilityLookup } from "../components/EquipmentAvailabilityLookup";
import { FleetExportAction, FleetPageActions, FleetPrimaryAction } from "../components/FleetPageActions";
import { FleetMobileCard } from "../components/FleetRowAndCard";
import { useFleetLocations } from "../hooks/forklifts/useFleetLocations";
import { useForkliftsIncremental } from "../hooks/forklifts/useForklifts";
import { useOccupiedForkliftIdsToday } from "../hooks/forklifts/useOccupiedForkliftIdsToday";
import { useFleetColumns } from "../hooks/useFleetColumns";
import type { Forklift } from "../hooks/forklifts/useForklifts";

const STATUS_OPTIONS = [
  { value: "all" as const, label: "Todos los estados" },
  ...FORKLIFT_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] || s })),
];

const EMPTY_FORKLIFTS: Forklift[] = [];
const EMPTY_MAP: Map<string, string> = new Map();
const EMPTY_SET: Set<string> = new Set();
const FLEET_FACETS = {
  q: { type: "text" as const, fields: ["name", "model", "manufacturer", "serial_number"] as (keyof Forklift)[] },
  status: { type: "enum" as const, field: "status" as keyof Forklift, options: FORKLIFT_STATUSES },
};

function deriveForkliftsForFilter(forklifts: Forklift[], rentedIds: Set<string> | undefined): Forklift[] {
  return forklifts.map((f) => {
    if (!rentedIds || f.status !== "available") return f;
    const derived = rentedIds.has(f.id) ? ("rented" as const) : ("available" as const);
    return derived === f.status ? f : { ...f, status: derived };
  });
}

function getActiveFilterLabels(status: string): string[] | undefined {
  if (status === "all") return undefined;
  return [`Estado: ${STATUS_LABELS[status] ?? status}`];
}

export default function FleetPage() {
  const forkliftPages = useForkliftsIncremental();
  const { isLoading, isError, refetch } = forkliftPages;
  const forklifts = useMemo(
    () => forkliftPages.data?.pages.flatMap((page) => page.slice(0, LIST_PAGE_LIMIT)) ?? EMPTY_FORKLIFTS,
    [forkliftPages.data],
  );
  // Ocupación operativa compartida con Panel y Calendario: una reserva
  // confirmada vigente ocupa una unidad available; una completada no lo hace.
  const { data: rentedIds, isLoading: occupiedLoading, isError: occupiedError, error: occupiedErrorValue, refetch: refetchOccupied } = useOccupiedForkliftIdsToday();
  // La RPC cuenta como comprometida una unidad con reserva confirmada vigente
  // hoy, con el mismo criterio del tablero y sin límite de filas.

  // v7.281.1 · memoizado: sin esto el arreglo era nuevo en cada render y la
  // tabla reiniciaba la paginación a la página 1.
  const forkliftsForFilter = useMemo(
    () => deriveForkliftsForFilter(forklifts, rentedIds),
    [forklifts, rentedIds],
  );

  // Tanda 3 P1-5: 1 request a la vista `forklift_current_location`
  // reemplaza useContracts + useDeliveries + useMaintenancePolicies.
  const locationsQuery = useFleetLocations();
  const fleetLocations = locationsQuery.data;
  const locationMap = fleetLocations?.locationMap ?? EMPTY_MAP;
  const activePolicyForkliftIds = fleetLocations?.activePolicyForkliftIds ?? EMPTY_SET;

  const navigate = useNavigateTransition();
  const canWrite = useHasModuleAccess("Flota", "full");
  usePageActions({ onNew: canWrite ? () => navigate("/fleet/new") : undefined, newLabel: canWrite ? "Nuevo equipo" : undefined });

  const columns = useFleetColumns(activePolicyForkliftIds, locationMap);

  const { values, set, filtered, filterKey, hasActive, reset } = useTableFilters<Forklift, typeof FLEET_FACETS>({
    items: forkliftsForFilter,
    facets: FLEET_FACETS,
  });

  const tableViewState = useTableViewState(filtered.length, [{ id: "name", desc: false }]);
  const table = useLiftgoTable<Forklift>({
    ...tableViewState,
    data: filtered,
    columns,
    getRowId: (f: Forklift) => f.id,
    initialSorting: [{ id: "name", desc: false }],
    resetKey: filterKey,
  });

  const notice = <div className="space-y-2">
    <EquipmentAvailabilityLookup equipment={forklifts} />
    {locationsQuery.isError && (
      <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-destructive">No se pudo actualizar ubicación y pólizas. La información mostrada puede estar incompleta.</p>
        <Button type="button" size="sm" variant="outline" disabled={locationsQuery.isFetching} onClick={() => { void locationsQuery.refetch(); }}>
          Reintentar ubicación y pólizas
        </Button>
      </div>
    )}
    {forkliftPages.hasNextPage && <p className="text-xs text-muted-foreground">La búsqueda y la consulta de disponibilidad incluyen los equipos cargados. Usa «Cargar más» para ampliar la lista; la exportación estará disponible al cargar todos.</p>}
  </div>;

  const filters = (
    <div className="space-y-3">
      <FiltersToolbar>
        <FiltersToolbar.StatusSelect
          value={values.status as string}
          onChange={(v) => set("status", v)}
          options={STATUS_OPTIONS}
          placeholder="Todos los estados"
        />
        <FiltersToolbar.ClearAll visible={hasActive} onClick={reset} />
      </FiltersToolbar>
    </div>
  );

  const activeFilterLabels = getActiveFilterLabels(values.status);

  const openCreate = () => navigate("/fleet/new");
  const exportFleet = () => {
    void (async () => {
      try {
        await exportToCsv(
          "flota.csv",
          filtered.map((f: Forklift) => ({
            Nombre: f.name,
            Modelo: f.model,
            "No. de Serie": f.serial_number || "",
            Combustible: f.fuel_type ? fuelTypeLabel(f.fuel_type) : "",
            Estado: f.status,
          })),
        );
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };

  return (
    <ListPageLayout
      title="Equipos"
      subtitle={forkliftPages.hasNextPage ? `${forklifts.length}+ equipos cargados` : `${forklifts.length} montacargas en la flota`}
      actions={<FleetPageActions onCreate={openCreate} onExport={exportFleet} exportDisabled={forkliftPages.hasNextPage} />}
      mobilePrimaryAction={<FleetPrimaryAction onCreate={openCreate} compact />}
      mobileActions={<FleetExportAction onExport={exportFleet} exportDisabled={forkliftPages.hasNextPage} compact />}
      notice={notice}
      search={
        <FiltersToolbar.Search
          value={values.q}
          onChange={(v) => set("q", v)}
          placeholder="Buscar por nombre, modelo…"
          className="w-full sm:min-w-64 sm:max-w-[45rem]"
        />
      }
      filters={filters}
      activeFilterLabels={activeFilterLabels}
      isLoading={isLoading || occupiedLoading}
      isError={isError || occupiedError}
      error={forkliftPages.error ?? occupiedErrorValue}
      hasMoreRows={forkliftPages.hasNextPage}
      loadMore={{ hasMore: forkliftPages.hasNextPage, isLoading: forkliftPages.isFetchingNextPage,
        onClick: () => { void forkliftPages.fetchNextPage(); }, loaded: forklifts.length }}
      onRetry={() => { void refetch(); void refetchOccupied(); }}
      onRefresh={() => { void refetch(); void refetchOccupied(); }}
      table={table}
      rowAction={{ columnId: "name", label: (f) => `Ver equipo ${f.name}`, to: (f) => `/fleet/${f.id}` }}
      onRowClick={(f) => navigate(`/fleet/${f.id}`)}
      hasActiveFilters={hasActive}
      onClearFilters={reset}
      emptyMessage="No se encontraron montacargas"
      emptyIcon={ForkliftIcon}
      emptyActionLabel={canWrite ? "Agregar montacargas" : undefined}
      onEmptyAction={canWrite ? () => navigate("/fleet/new") : undefined}
      skeletonColumns={6}
      mobileCardRender={(f) => (
        <FleetMobileCard
          forklift={f}
          hasActivePolicy={activePolicyForkliftIds.has(f.id)}
          location={locationMap.get(f.id)}
          to={`/fleet/${f.id}`}
        />
      )}
    />
  );
}
