import { useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { DownloadIcon, WarnIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BOOKINGS_RANGE_LIMIT, rentalDaysInclusive, useForkliftBookingsRange } from "@/features/bookings";
import { chartGridProps } from "@/lib/charts/chartTheme";
import { exportToCsv } from "@/lib/exportCsv";
import { notifyError } from "@/lib/ui/appFeedback";
import { useChartSizing } from "../hooks/useChartSizing";
import { useUtilizationByUnitReport } from "../hooks/useUtilizationReportData";
import { bookingsForForkliftInRange, type ClampedBooking, type DrilldownBooking } from "../lib/drilldown";
import { UtilizationDetailSheet } from "./drilldown/UtilizationDetailSheet";

interface Props {
  startDate: Date;
  endDate: Date;
}

type Row = { id: string; name: string; bookedDays: number; totalDays: number; utilization: number };
type RangeBooking = NonNullable<ReturnType<typeof useForkliftBookingsRange>["data"]>[number];
const EMPTY_UNIT_ROWS: Row[] = [];
const EMPTY_BOOKINGS_RAW: RangeBooking[] = [];
const EMPTY_CLAMPED_BOOKINGS: ClampedBooking[] = [];

function TruncatedRangeAlert() {
  return (
    <Alert>
      <WarnIcon className="h-4 w-4" />
      <AlertDescription>
        El rango seleccionado supera {BOOKINGS_RANGE_LIMIT} reservas; el detalle por
        unidad muestra solo las primeras {BOOKINGS_RANGE_LIMIT}. Reduce el rango de
        fechas para ver el detalle completo.
      </AlertDescription>
    </Alert>
  );
}

/** QA-REP-03: recorta el nombre para que la etiqueta del eje no se solape. */
function truncateLabel(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

const BAR_HEIGHT = 28;

function UtilizationChartCard({ data }: { data: Row[] }) {
  const { tick, isMobile } = useChartSizing();
  // QA-REP-03: barras horizontales + scroll interno. Con muchas unidades el
  // gráfico vertical volvía ilegibles las etiquetas del eje X.
  const chartHeight = Math.max(data.length * BAR_HEIGHT + 24, 160);
  const handleExport = () => {
    void (async () => {
      try {
        await exportToCsv("reporte-utilizacion.csv", data.map((r) => ({
          ID: r.id,
          Montacargas: r.name,
          "Días reservados": r.bookedDays,
          "Días totales": r.totalDays,
          "Ocupación reservada %": r.utilization,
        })));
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };
  return (
    <Card>
      <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <CardTitle className="text-base">Ocupación reservada por unidad</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">Porcentaje de días del rango con reserva, aunque el equipo aún no haya sido entregado.</p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" disabled={data.length === 0} onClick={handleExport}>
          <DownloadIcon className="h-4 w-4 mr-1" />Exportar CSV
        </Button>
      </CardHeader>
      <CardContent>
        <div className="max-h-[26rem] overflow-y-auto pr-1">
          <div style={{ height: `${chartHeight}px` }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
                <CartesianGrid {...chartGridProps} horizontal={false} />
                <XAxis type="number" unit="%" domain={[0, 100]} tick={tick} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={isMobile ? 96 : 140}
                  tick={tick}
                  interval={0}
                  tickFormatter={(value: string) => truncateLabel(value, isMobile ? 12 : 18)}
                />
                <Tooltip formatter={(val) => `${Number(val)}%`} />
                <Bar dataKey="utilization" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const UTILIZATION_COLUMNS: ColumnDef<Row>[] = [
  { id: "name", header: "Montacargas", accessorKey: "name", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "bookedDays", header: "Días Reservados", accessorKey: "bookedDays", meta: { kind: "number" }, cell: ({ row }) => row.original.bookedDays },
  { id: "totalDays", header: "Días Totales", accessorKey: "totalDays", meta: { kind: "number" }, cell: ({ row }) => row.original.totalDays },
  { id: "utilization", header: "Ocupación %", accessorKey: "utilization", meta: { kind: "number" }, cell: ({ row }) => <span className="font-mono">{row.original.utilization}%</span> },
];

function toDrilldownBooking(b: {
  id: string;
  booking_number: string;
  customer_name: string | null;
  forklift_id: string;
  start_date: string;
  end_date: string;
  status: string;
}): DrilldownBooking {
  return {
    id: b.id,
    booking_number: b.booking_number,
    customer_name: b.customer_name,
    forklift_id: b.forklift_id,
    start_date: b.start_date,
    end_date: b.end_date,
    status: b.status,
  };
}
function SelectedUnitSheet({ selected, onClose, totalDaysRange, bookings, bookingsPending, bookingsError, bookingsFetching, onRetryBookings }: {
  selected: Row | null;
  onClose: () => void;
  totalDaysRange: number;
  bookings: ClampedBooking[];
  bookingsPending: boolean;
  bookingsError: boolean;
  bookingsFetching: boolean;
  onRetryBookings: () => void;
}) {
  return (
    <UtilizationDetailSheet
      open={selected !== null}
      onOpenChange={(o) => { if (!o) onClose(); }}
      forkliftName={selected?.name ?? null}
      bookedDays={selected?.bookedDays ?? 0}
      totalDays={selected?.totalDays ?? totalDaysRange}
      utilization={selected?.utilization ?? 0}
      bookings={bookings}
      bookingsPending={bookingsPending}
      bookingsError={bookingsError}
      bookingsFetching={bookingsFetching}
      onRetryBookings={onRetryBookings}
    />
  );
}


export function UtilizationReport({ startDate, endDate }: Props) {
  // FIX-FE-01: agregación server-side vía RPC (useBookings/useForklifts están
  // capados a 501 filas). La unión de días anti-traslape vive en SQL.
  const { data = EMPTY_UNIT_ROWS, isError, isFetching, refetch } = useUtilizationByUnitReport(startDate, endDate);
  const [selected, setSelected] = useState<Row | null>(null);
  // Drilldown: solo reservas del equipo seleccionado en el rango (evita cargar todo el rango al abrir el reporte).
  const { data: bookingsRaw = EMPTY_BOOKINGS_RAW, isPending: bookingsPending, isError: bookingsError, isFetching: bookingsFetching, refetch: refetchBookings } = useForkliftBookingsRange(selected?.id ?? null, startDate, endDate);
  // R2 Bajo 13b: el drilldown está capado a BOOKINGS_RANGE_LIMIT reservas; antes
  // solo había un console.warn invisible para el usuario. Recortar y avisar.
  const rangeTruncated = bookingsRaw.length > BOOKINGS_RANGE_LIMIT;
  const drilldownBookings = useMemo<DrilldownBooking[]>(() => {
    const sliced = rangeTruncated ? bookingsRaw.slice(0, BOOKINGS_RANGE_LIMIT) : bookingsRaw;
    return sliced.map(toDrilldownBooking);
  }, [bookingsRaw, rangeTruncated]);
  const totalDaysRange = data[0]?.totalDays ?? Math.max(rentalDaysInclusive(startDate, endDate), 1);

  const selectedBookings = useMemo(
    () => (selected ? bookingsForForkliftInRange(drilldownBookings, selected.id, startDate, endDate) : EMPTY_CLAMPED_BOOKINGS),
    [drilldownBookings, selected, startDate, endDate],
  );

  const table = useLiftgoTable<Row>({
    data,
    columns: UTILIZATION_COLUMNS,
    getRowId: (r) => r.id,
    initialSorting: [{ id: "utilization", desc: true }],
    paginated: false,
  });


  // R22-B: nunca mostrar "sin datos" (ni exportar CSV vacío) cuando la carga falló.
  if (isError) {
    return (
      <QueryErrorState
        entity="el reporte de utilización"
        onRetry={() => { void refetch(); }}
        isRetrying={isFetching}
      />
    );
  }

  return (
    <>
      {!bookingsError && !bookingsPending && rangeTruncated ? <TruncatedRangeAlert /> : null}
      <UtilizationChartCard data={data} />
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <DataTableV2
            table={table}
            emptyMessage="Sin datos en el rango"
            rowAction={{ columnId: "name", label: (r) => `Ver utilización de ${r.name}` }}
            onRowClick={(r) => setSelected(r)}
          />
        </CardContent>
      </Card>
      <SelectedUnitSheet
        selected={selected}
        onClose={() => setSelected(null)}
        totalDaysRange={totalDaysRange}
        bookings={selectedBookings}
        bookingsPending={bookingsPending}
        bookingsError={bookingsError}
        bookingsFetching={bookingsFetching}
        onRetryBookings={() => { void refetchBookings(); }}
      />
    </>

  );
}
