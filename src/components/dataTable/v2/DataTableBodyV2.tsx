import type { TableRowAction } from "@/components/dataTable/v2/types";
import { EmptyRow } from "@/components/feedback/EmptyRow";
import { TableBody, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DataTableRowCells } from "./DataTableRowCells";
import { buildRowHandlers } from "./rowInteraction";
import { useRowHoverIntent } from "./useRowHoverIntent";
import { VirtualBody } from "./VirtualBody";
import type { LiftgoRow } from "./types";
import type { RowData } from "@tanstack/react-table";
import type { ReactNode, RefObject, RefCallback } from "react";

interface Props<T extends RowData> {
  rows: LiftgoRow<T>[];
  virtualScrollRef?: RefObject<HTMLDivElement | null>;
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
  virtualScrollRef,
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

  const totalCols = columnCount + (showSelection ? 1 : 0);
  if (rows.length === 0) {
    return (
      <TableBody>
        <EmptyRow colSpan={totalCols} message={emptyMessage} />
      </TableBody>
    );
  }

  function renderRow(index: number, measure?: RefCallback<HTMLTableRowElement>) {
    const row = rows[index];
    const item = row.original;
    const isSelected = selectedIds.has(row.id);
    return (
      <TableRow
        key={row.id}
        ref={measure}
        data-index={measure ? index : undefined}
        data-state={isSelected ? "selected" : undefined}
        className={cn(
          index % 2 === 1 && "bg-muted/40",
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
  }

  if (virtualScrollRef) {
    return <VirtualBody count={rows.length} totalCols={totalCols} scrollRef={virtualScrollRef} renderRow={renderRow} />;
  }
  return <TableBody>{rows.map((_, index) => renderRow(index))}</TableBody>;
}
