import { useRef, type ReactNode } from "react";
import type { TableRowAction } from "@/components/dataTable/v2/types";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { Table } from "@/components/ui/table";
import { useIsTabletOrBelow } from "@/hooks/use-mobile";
import { DataTableBodyV2 } from "./DataTableBodyV2";
import { DataTableHeaderV2 } from "./DataTableHeaderV2";
import { VirtualBody } from "./VirtualBody";
import type { DataTableSelectionContext, LiftgoTable } from "./types";
import type { RowData } from "@tanstack/react-table";

interface Props<T extends RowData> {
  table: LiftgoTable<T>;
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (item: T) => void;
  rowAction?: TableRowAction<T>;
  onRowHover?: (item: T) => void;
  rowClassName?: (item: T) => string | undefined;
  mobileCardRender?: (item: T) => ReactNode;
  footer?: ReactNode;
  className?: string;
  enableRowSelection?: boolean;
  selectionToolbar?: (ctx: DataTableSelectionContext<T>) => ReactNode;
  virtualized?: boolean;
  virtualizationThreshold?: number;
}

function buildToolbar<T extends RowData>(
  table: LiftgoTable<T>,
  enabled: boolean,
  render: ((ctx: DataTableSelectionContext<T>) => ReactNode) | undefined,
): ReactNode {
  if (!enabled || !render) return null;
  const sel = table.state.rowSelection;
  const selectedIds = Object.keys(sel).filter((k) => sel[k]);
  if (selectedIds.length === 0) return null;
  const ctx: DataTableSelectionContext<T> = {
    selectedIds,
    selectedRows: table.getSelectedRowModel().rows.map((r) => r.original),
    clearSelection: () => table.resetRowSelection(),
  };
  return render(ctx);
}

export function DataTableV2<T extends RowData>({
  table,
  isLoading,
  emptyMessage = "Sin resultados",
  onRowClick,
  rowAction,
  onRowHover,
  rowClassName,
  mobileCardRender,
  footer,
  className,
  enableRowSelection = false,
  selectionToolbar,
  virtualized = false,
  virtualizationThreshold = 100,
}: Props<T>) {
  // V1-F6: mismo breakpoint que ListPageLayout (<1024px, useIsTabletOrBelow);
  // antes divergía (<768px) y entre 768–1023px la página mostraba tarjetas
  // mientras un DataTableV2 directo seguía en tabla.
  const isTabletOrBelow = useIsTabletOrBelow();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const rows = table.getRowModel().rows;
  const columnCount = table.getAllLeafColumns().length;

  if (isLoading) return <TableSkeleton columnCount={columnCount} rows={5} />;

  if (isTabletOrBelow && mobileCardRender) {
    return (
      <MobileCardList
        items={rows}
        keyExtractor={(row) => row.id}
        emptyMessage={emptyMessage}
        renderCard={(row) => mobileCardRender(row.original)}
      />
    );
  }

  const toolbar = buildToolbar(table, enableRowSelection, selectionToolbar);
  const useVirtual = virtualized && rows.length > virtualizationThreshold;
  const selectionState = table.state.rowSelection;
  // R-Sel: llave estable de string; `rows` no cambia de identidad al seleccionar,
  // así que sin esto el body queda memoizado y los checkboxes no se marcan.
  const selectionKey = Object.keys(selectionState)
    .filter((k) => selectionState[k])
    .sort()
    .join(",");
  const bodyProps = {
    rows,
    columnCount,
    emptyMessage,
    showSelection: enableRowSelection,
    selectionKey,
    onRowClick,
    rowAction,
    onRowHover,
    rowClassName,
  };


  return (
    <div className="space-y-2">
      {toolbar}
      <Table className={className} wrapperClassName="max-h-[75dvh]" wrapperRef={scrollContainerRef}>
        <DataTableHeaderV2 table={table} showSelection={enableRowSelection} />
        {useVirtual ? <VirtualBody {...bodyProps} scrollRef={scrollContainerRef} /> : <DataTableBodyV2 {...bodyProps} />}
        {footer}
      </Table>
    </div>
  );
}
