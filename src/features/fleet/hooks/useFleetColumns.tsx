import { useMemo } from "react";
import type { ColumnDef } from "@/components/dataTable/v2";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { SecurityIcon } from "@/components/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Untranslated } from "@/components/ui/Untranslated";
import { FUEL_TYPE_LABELS } from "@/lib/constants";
import type { Forklift } from "./forklifts/useForklifts";

export function useFleetColumns(
  activePolicyForkliftIds: Set<string>,
  locationMap: Map<string, string>,
): ColumnDef<Forklift>[] {
  return useMemo<ColumnDef<Forklift>[]>(() => [
      {
        id: "name",
        header: "ID",
        accessorKey: "name",
        cell: ({ row }) => {
          const f = row.original;
          return (
            <Untranslated as="span" className="font-mono font-medium flex items-center gap-1.5">
              {f.name}
              {activePolicyForkliftIds.has(f.id) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span role="img" aria-label="Póliza de mantenimiento activa" className="shrink-0">
                      <SecurityIcon aria-hidden="true" className="h-3.5 w-3.5 text-success" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Póliza de mantenimiento activa</TooltipContent>
                </Tooltip>
              )}
            </Untranslated>
          );
        },
      },
      {
        id: "model",
        header: "Modelo",
        accessorKey: "model",
        // Oleada 1 (A-7): nombres largos truncan con tooltip completo
        meta: { cellClassName: "max-w-[240px]" },
        cell: ({ row }) => {
          const m = row.original.model || "—";
          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="block truncate">{m}</span>
              </TooltipTrigger>
              <TooltipContent>{m}</TooltipContent>
            </Tooltip>
          );
        },
      },
      {
        id: "serial_number",
        header: "No. de Serie",
        accessorFn: (f) => f.serial_number || "",
        cell: ({ row }) => row.original.serial_number ? <Untranslated className="font-mono text-xs">{row.original.serial_number}</Untranslated> : <span className="font-mono text-xs">—</span>,
      },
      {
        id: "fuel_type",
        header: "Combustible",
        accessorFn: (f) => f.fuel_type || "",
        cell: ({ row }) => (row.original.fuel_type ? (FUEL_TYPE_LABELS[row.original.fuel_type] || row.original.fuel_type) : "—"),
      },
      {
        id: "status",
        header: "Estado",
        accessorKey: "status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "location",
        header: "Ubicación registrada",
        enableSorting: false,
        meta: { cellClassName: "hidden lg:table-cell text-xs text-muted-foreground max-w-[200px] truncate" },
        cell: ({ row }) => {
          const loc = locationMap.get(row.original.id) || "Sin confirmar";
          return <span title={loc}>{loc}</span>;
        },
      },
    ], [activePolicyForkliftIds, locationMap]);
}
