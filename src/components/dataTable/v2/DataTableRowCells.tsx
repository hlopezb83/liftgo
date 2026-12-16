import { flexRender, type RowData } from "@tanstack/react-table";
import type { TableRowAction } from "@/components/dataTable/v2/types";
import { Checkbox } from "@/components/ui/checkbox";
import { TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { resolveColumnKind } from "./columnKind";
import { DataTableRowAction } from "./DataTableRowAction";
import { alignClass } from "./sorting";
import type { LiftgoRow } from "./types";

export function DataTableRowCells<T extends RowData>({
  row,
  showSelection,
  isSelected,
  rowAction,
  onRowClick,
}: {
  row: LiftgoRow<T>;
  showSelection: boolean;
  isSelected: boolean;
  rowAction?: TableRowAction<T>;
  onRowClick?: (item: T) => void;
}) {
  const item = row.original;
  return (
    <>
      {showSelection && (
        <TableCell className="w-10 px-3" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={isSelected}
            disabled={!row.getCanSelect()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Seleccionar fila"
          />
        </TableCell>
      )}
      {row.getVisibleCells().map((cell) => {
        const meta = cell.column.columnDef.meta;
        const { align, kindClassName } = resolveColumnKind(meta);
        return (
          <TableCell
            key={cell.id}
            className={cn(
              alignClass[align],
              kindClassName,
              meta?.hideOnMobile && "hidden md:table-cell",
              meta?.cellClassName,
            )}
          >
            <DataTableRowAction item={item} columnId={cell.column.id} action={rowAction} onActivate={onRowClick}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </DataTableRowAction>
          </TableCell>
        );
      })}
    </>
  );
}
