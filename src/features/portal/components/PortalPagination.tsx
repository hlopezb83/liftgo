import { TablePagination } from "@/components/feedback/TablePagination";
import type { ComponentProps } from "react";

export function PortalPagination(props: ComponentProps<typeof TablePagination>) {
  return props.totalPages > 1 ? (
    <div className="border-t px-4">
      <TablePagination {...props} />
    </div>
  ) : null;
}
