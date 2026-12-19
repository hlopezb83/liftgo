import { useState } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { TablePagination } from "@/components/feedback/TablePagination";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDateMty } from "@/lib/format/dateFormats";
import { usePortalBookingsPage, type PortalBookingRow } from "../hooks/useCustomerPortal";

type Booking = PortalBookingRow;

const PAGE_SIZE = 25;
const EMPTY_BOOKINGS: Booking[] = [];

const PORTAL_RENTAL_COLUMNS: ColumnDef<Booking>[] = [
  {
    id: "equipo",
    header: "Equipo",
    accessorFn: (b) => `${b.forklifts?.name ?? ""} ${b.forklifts?.model ?? ""}`.trim(),
    cell: ({ row }) => (
      <span className="font-medium">
        {row.original.forklifts?.name || "—"} — {row.original.forklifts?.model || ""}
      </span>
    ),
  },
  {
    id: "start_date",
    header: "Fecha Inicio",
    accessorKey: "start_date",
    meta: { kind: "date" },
    cell: ({ row }) => formatDateMty(row.original.start_date),
  },
  {
    id: "end_date",
    header: "Fecha Fin",
    accessorKey: "end_date",
    meta: { kind: "date" },
    cell: ({ row }) => formatDateMty(row.original.end_date),
  },
  {
    id: "status",
    header: "Estado",
    accessorKey: "status",
    meta: { kind: "badge" },
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
];

export default function PortalRentals() {
  const [page, setPage] = useState(1);
  const { data: result, isLoading, isError, error, refetch } = usePortalBookingsPage(page, PAGE_SIZE);
  const bookings = result?.rows ?? EMPTY_BOOKINGS;
  const totalPages = Math.max(1, Math.ceil((result?.totalCount ?? 0) / PAGE_SIZE));
  const isMobile = useIsMobile();

  const table = useLiftgoTable<Booking>({
    data: bookings,
    columns: PORTAL_RENTAL_COLUMNS,
    getRowId: (b) => b.id,
    initialSorting: [{ id: "start_date", desc: true }],
    enableSorting: false,
    paginated: false,
  });

  if (isLoading) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Mis Rentas" />
        <TableSkeleton rows={6} columnCount={5} />
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Mis Rentas" />
        <QueryErrorState entity="tus rentas" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="wide">
      <PageHeader title="Mis Rentas" />
      {isMobile ? (
        <div className="space-y-4">
          <MobileCardList
            items={bookings}
            keyExtractor={(b) => b.id}
            emptyMessage="Aún no tienes rentas. Cuando tengas una renta activa aparecerá aquí. ¿Necesitas un montacargas? Solicita una cotización con tu ejecutivo de cuenta."
            renderCard={(b) => (
              <Card>
                <CardContent className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">
                      {b.forklifts?.name || "—"}
                      {b.forklifts?.model ? ` — ${b.forklifts.model}` : ""}
                    </span>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {formatDateMty(b.start_date)} → {formatDateMty(b.end_date)}
                  </div>
                </CardContent>
              </Card>
            )}
          />
          {totalPages > 1 && (
            <div className="border-t px-4">
              <TablePagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardHeader><CardTitle className="text-base">Historial de Reservas</CardTitle></CardHeader>
          <CardContent className="p-0">
            <DataTableV2 table={table} emptyMessage="Aún no tienes rentas. Cuando tengas una renta activa aparecerá aquí. ¿Necesitas un montacargas? Solicita una cotización con tu ejecutivo de cuenta." />
            {totalPages > 1 && (
              <div className="border-t px-4">
                <TablePagination page={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
