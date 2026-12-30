import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, type ReactNode, type RefCallback, type RefObject } from "react";
import { TableBody, TableRow } from "@/components/ui/table";

interface Props {
  count: number;
  totalCols: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  renderRow: (index: number, measure: RefCallback<HTMLTableRowElement>) => ReactNode;
}

export function VirtualBody({ count, totalCols, scrollRef, renderRow }: Props) {
  const fallbackRef = useRef<HTMLTableSectionElement>(null);
  // `useVirtualizer` retorna una API imperativa que muta internamente y no puede
  // memoizarse por el React Compiler. Es un patrón oficial de TanStack Virtual.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current ?? fallbackRef.current,
    estimateSize: () => 44,
    overscan: 8,
  });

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
      {items.map(({ index }) => renderRow(index, virtualizer.measureElement))}
      {paddingBottom > 0 && (
        <TableRow aria-hidden className="border-0 hover:bg-transparent">
          <td colSpan={totalCols} style={{ height: paddingBottom, padding: 0, border: 0 }} />
        </TableRow>
      )}
    </TableBody>
  );
}
