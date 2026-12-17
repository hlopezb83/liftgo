import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, type ReactNode, type RefObject } from "react";
import type { TableRowAction } from "@/components/dataTable/v2/types";
import { EmptyRow } from "@/components/feedback/EmptyRow";
import { TableBody, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DataTableRowCells } from "./DataTableRowCells";
import { buildRowHandlers } from "./rowInteraction";
import { useRowHoverIntent } from "./useRowHoverIntent";
import type { LiftgoRow } from "./types";
import type { RowData } from "@tanstack/react-table";

interface Props<T extends RowData> {
  rows: LiftgoRow<T>[];
  columnCount: number;
  emptyMessage: string;
  showSelection: boolean;
  /** R-Sel: ver `DataTableBodyV2`; invalida el memo cuando cambia la selección. */
  selectionKey?: string;
  onRowClick?: (item: T) => void;
  rowAction?: TableRowAction<T>;
  rowClassName?: (item: T) => string | undefined;
  onRowHover?: (item: T) => void;
  estimateRowHeight?: number;
  scrollRef?: RefObject<HTMLDivElement | null>;
}

export function VirtualBody<T extends RowData>({
  rows,
  columnCount,
  emptyMessage,
  showSelection,
  selectionKey = "",
  onRowClick,
  rowAction,
  rowClassName,
  onRowHover,
  estimateRowHeight = 44,
  scrollRef,
}: Props<T>): ReactNode {
  const selectedIds = new Set(selectionKey ? selectionKey.split(",") : []);
  const fallbackRef = useRef<HTMLTableSectionElement>(null);
  const { arm: armHover, disarm: disarmHover } = useRowHoverIntent(onRowHover);
  // `useVirtualizer` retorna una API imperativa que muta internamente y no puede
  // memoizarse por el React Compiler. Es un patrón oficial de TanStack Virtual.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef?.current ?? fallbackRef.current,
    estimateSize: () => estimateRowHeight,
    overscan: 8,
  });

  const totalCols = columnCount + (showSelection ? 1 : 0);

  if (rows.length === 0) {
    return (
      <TableBody>
        <EmptyRow colSpan={totalCols} message={emptyMessage} />
      </TableBody>
    );
  }

  const items = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const paddingTop = items.length > 0 ? items[0].start : 0;
  const paddingBottom = items.length > 0 ? totalSize - items[items.length - 1].end : 0;

  return (
    <TableBody ref={fallbackRef}>
      {paddingTop > 0 && (
        <TableRow aria-hidden className="border-0 hover:bg-transparent">
          <td colSpan={totalCols} style={{ height: paddingTop, padding: 0, border: 0 }} />
        </TableRow>
      )}
      {items.map((vi) => {
        const row = rows[vi.index];
        const item = row.original;
        const isSelected = selectedIds.has(row.id);
        return (
          <TableRow
            key={row.id}
            data-index={vi.index}
            data-state={isSelected ? "selected" : undefined}
            ref={virtualizer.measureElement}
            className={cn(
              vi.index % 2 === 1 && "bg-muted/40",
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
      {paddingBottom > 0 && (
        <TableRow aria-hidden className="border-0 hover:bg-transparent">
          <td colSpan={totalCols} style={{ height: paddingBottom, padding: 0, border: 0 }} />
        </TableRow>
      )}
    </TableBody>
  );
}
