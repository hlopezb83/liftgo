import type { LiftgoTableFeatures } from "./features";
import type { HistoryState } from "@tanstack/react-router";
import type {
  ColumnDef as TanstackColumnDef,
  Header as TanstackHeader,
  ReactTable,
  Row as TanstackRow,
  RowData,
  TableFeatures,
} from "@tanstack/react-table";

export type ColumnDef<T extends RowData> = TanstackColumnDef<LiftgoTableFeatures, T>;
export type LiftgoTable<T extends RowData> = ReactTable<LiftgoTableFeatures, T>;
export type LiftgoRow<T extends RowData> = TanstackRow<LiftgoTableFeatures, T>;
export type LiftgoHeader<T extends RowData> = TanstackHeader<LiftgoTableFeatures, T>;

export type ColumnAlign = "left" | "right" | "center";

/** R21 C-1: tipo semántico de columna — define alineación, fuente y formato por defecto. */
export type ColumnKind = "text" | "number" | "money" | "date" | "badge";

/** The primary link or inspector action lives inside a cell, never on the row role. */
export interface TableRowAction<T> {
  columnId: string;
  label: (item: T) => string;
  /** Href interno (puede incluir `?query`/`#hash`); se separa con `hrefTarget`. */
  to?: (item: T) => string;
  state?: (item: T) => HistoryState;
}

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- TS2428 requires identical generic parameters for module augmentation.
  interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue> {
    align?: ColumnAlign;
    /** Tipo semántico; DataTableV2 aplica align + font-mono/tabular-nums automáticamente. */
    kind?: ColumnKind;
    hideOnMobile?: boolean;
    headClassName?: string;
    cellClassName?: string;
  }
}


export interface DataTableSelectionContext<T> {
  selectedIds: string[];
  selectedRows: T[];
  clearSelection: () => void;
}
