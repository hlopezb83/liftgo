import { ReactNode } from "react";
import { DataTablePaginationV2 } from "@/components/dataTable/v2/DataTablePaginationV2";
import { LoadMoreButton, type LoadMoreProps } from "@/components/layout/listPage/LoadMoreFooter";
import { TableContent, type TableContentProps } from "@/components/layout/listPage/TableContent";
import { Card, CardContent } from "@/components/ui/card";

interface Props<T extends { id?: string }> extends TableContentProps<T> {
  customContent?: ReactNode;
  hasMoreRows?: boolean;
  rowCount?: number;
  loadMore?: LoadMoreProps;
}

// A local filter can hide every row on the first page. Keep older pages reachable.
function loadMoreAction(ready: boolean, loadMore?: LoadMoreProps) {
  return ready && loadMore?.hasMore ? <LoadMoreButton {...loadMore} /> : undefined;
}

export function ListPageBody<T extends { id?: string }>({
  customContent, hasMoreRows = false, rowCount, loadMore, ...content
}: Props<T>) {
  const { isLoading, isError, showEmpty, showMobileCards, items, table } = content;
  const ready = !isLoading && !isError;
  const hasContent = ready && !showEmpty;
  if (customContent && hasContent) return <>{customContent}</>;

  const hasPagination = ready && items.length > 0 && !!table;
  const moreButton = loadMoreAction(ready, loadMore);
  const mobileCardsReady = showMobileCards && hasContent;

  const body = (
    <>
      <TableContent {...content} />
      {hasPagination && (
        <div className={mobileCardsReady ? "rounded-lg border bg-card py-3" : undefined}>
          <DataTablePaginationV2
            table={table}
            hasMoreRows={hasMoreRows}
            rowCount={rowCount}
            action={moreButton}
          />
        </div>
      )}
      {!hasPagination && moreButton && (
        <div className="flex justify-center border-t px-4 py-3">
          {moreButton}
        </div>
      )}
    </>
  );

  if (mobileCardsReady) return <div className="space-y-3">{body}</div>;

  return <Card><CardContent className="p-0">{body}</CardContent></Card>;
}
