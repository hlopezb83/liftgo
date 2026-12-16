import type { TableRowAction } from "@/components/dataTable/v2/types";
import { EmptyRow } from "@/components/feedback/EmptyRow";
import { TableBody, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DataTableRowCells } from "./DataTableRowCells";
import { buildRowHandlers } from "./rowInteraction";
import { useRowHoverIntent } from "./useRowHoverIntent";
import type { LiftgoRow } from "./types";
import type { RowData } from "@tanstack/react-table";
import type { ReactNode } from "react";

interface Props<T extends RowData> {
  rows: LiftgoRow<T>[];
  columnCount: number;
  emptyMessage: string;
  showSelection: boolean;
  /**
   * R-Sel: ids seleccionados serializados. `rows` conserva la MISMA referencia
   * entre renders (TanStack cachea el row model), así que el React Compiler
   * memoizaba el body y los checkboxes nunca se pintaban marcados. Esta llave
   * de string cambia con la selección e invalida el memo.
   */
  selectionKey?: string;
  onRowClick?: (item: T) => void;
  rowAction?: TableRowAction<T>;
  rowClassName?: (item: T) => string | undefined;
  onRowHover?: (item: T) => void;
}

export function DataTableBodyV2<T extends RowData>({
  rows,
  columnCount,
  emptyMessage,
  showSelection,
  selectionKey = "",
  onRowClick,
  rowAction,
  rowClassName,
  onRowHover,
}: Props<T>): ReactNode {
  const { arm: armHover, disarm: disarmHover } = useRowHoverIntent(onRowHover);
  const selectedIds = new Set(selectionKey ? selectionKey.split(",") : []);

  if (rows.length === 0) {
    return (
      <TableBody>
        <EmptyRow colSpan={columnCount + (showSelection ? 1 : 0)} message={emptyMessage} />
      </TableBody>
    );
  }

  return (
    <TableBody>
      {rows.map((row, rowIndex) => {
        const item = row.original;
        const isSelected = selectedIds.has(row.id);

        return (
          <TableRow
            key={row.id}
            data-state={isSelected ? "selected" : undefined}
            className={cn(
              // Oleada 1 (A-8): zebra uniforme en todas las tablas
              rowIndex % 2 === 1 && "bg-muted/40",
              onRowClick && "cursor-pointer",
              rowClassName?.(item),
            )}
            {...buildRowHandlers(item, { onRowClick, onRowHover, armHover, disarmHover })}
          >
            <DataTableRowCells
              row={row}
              showSelection={showSelection}
              isSelected={isSelected}
              rowAction={rowAction}
              onRowClick={onRowClick}
            />
          </TableRow>
        );
      })}
    </TableBody>
  );
}

