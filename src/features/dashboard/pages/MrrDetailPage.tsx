import { DataTableV2, useLiftgoTable } from "@/components/dataTable/v2";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { FleetIcon, WarnIcon } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableFooter, TableRow, TableCell } from "@/components/ui/table";
import { useIsTabletOrBelow } from "@/hooks/use-mobile";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { MrrKpiCluster } from "../components/MrrKpiCluster";
import { MrrMobileList } from "../components/MrrMobileList";
import { useMrrColumns, type MrrItem } from "../hooks/useMrrColumns";
import { useMrrDetail } from "../hooks/useMrrDetail";

const EMPTY_MRR_ITEMS: MrrItem[] = [];

export default function MrrDetailPage() {
  const { data, isLoading, isError, error, refetch } = useMrrDetail();
  const isTabletOrBelow = useIsTabletOrBelow();
  const columns = useMrrColumns();
  const items = data?.items ?? EMPTY_MRR_ITEMS;
  const totalMrr = data?.total_mrr ?? 0;
  const fxMissingCount = data?.fx_missing_count ?? 0;


  const table = useLiftgoTable<MrrItem>({
    data: items,
    columns,
    getRowId: (item) => item.forklift_id,
    initialSorting: [{ id: "monthly_rate", desc: true }],
    paginated: false,
  });

  return (
    <PageContainer>
      <PageHeader
        title="Ingreso mensual recurrente (MRR)"
        subtitle="Detalle de montacargas actualmente rentados"
        backHref="/"
        backLabel="Panel"
      />

      {/* A4-04: falso-cero en el KPI financiero estrella — ux-r3 lo había
          reportado cubierto por error; el cluster solo recibía isLoading. */}
      {isError ? (
        <QueryErrorState entity="el detalle de ingreso mensual recurrente" error={error} onRetry={() => { void refetch(); }} />
      ) : (
      <>
      {fxMissingCount > 0 && (
        <Alert variant="warning">
          <WarnIcon className="h-4 w-4" />
          <AlertTitle>Rentas en divisa sin tipo de cambio</AlertTitle>
          <AlertDescription>
            {fxMissingCount} renta{fxMissingCount === 1 ? "" : "s"} recurrente
            {fxMissingCount === 1 ? "" : "s"} en divisa sin tipo de cambio
            {fxMissingCount === 1 ? " no se incluyó" : " no se incluyeron"} en el total.
            Captura el tipo de cambio en la reserva para que sume al MRR.
          </AlertDescription>
        </Alert>
      )}
      <MrrKpiCluster items={items} totalMrr={totalMrr} isLoading={isLoading} />


      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Montacargas Rentados</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <MrrTableSection
            items={items}
            totalMrr={totalMrr}
            isLoading={isLoading}
            isTabletOrBelow={isTabletOrBelow}
            table={table}
          />
        </CardContent>
      </Card>
      </>
      )}
    </PageContainer>
  );
}

interface TableSectionProps {
  items: MrrItem[];
  totalMrr: number;
  isLoading: boolean;
  isTabletOrBelow: boolean;
  table: ReturnType<typeof useLiftgoTable<MrrItem>>;
}

function MrrTableSection({ items, totalMrr, isLoading, isTabletOrBelow, table }: TableSectionProps) {
  if (!isLoading && items.length === 0) {
    return (
      <div className="py-12">
        <EmptyState
          icon={FleetIcon}
          title="Sin montacargas rentados"
          subtitle="Actualmente no hay equipos rentados."
        />
      </div>
    );
  }
  if (isTabletOrBelow) {
    if (isLoading) {
      return <TableSkeleton columnCount={3} rows={4} />;
    }
    return <MrrMobileList items={items} totalMrr={totalMrr} />;
  }
  const footer = items.length > 0 ? (
    <TableFooter>
      <TableRow>
        <TableCell colSpan={5} className="font-bold">Total MRR</TableCell>
        <TableCell className="text-right font-bold font-mono">
          {formatCurrency(totalMrr)}
        </TableCell>
      </TableRow>
    </TableFooter>
  ) : null;
  return (
    <DataTableV2
      table={table}
      isLoading={isLoading}
      emptyMessage="Sin montacargas rentados"
      footer={footer}
    />
  );
}
