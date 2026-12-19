import { KpiTile } from "@/components/domain/KpiTile";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { CalendarDays, InvoiceIcon, ExpenseIcon } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { Skeleton } from "@/components/ui/skeleton";
import { countLabel } from "@/lib/format/countLabel";
import { formatCompactCurrency, formatCurrency } from "@/lib/format/formatCurrency";
import { PortalBookingsCard, PortalRecentInvoicesCard } from "../components/PortalSections";
import { PortalUpcomingDues } from "../components/PortalUpcomingDues";
import { usePortalCustomer, usePortalBookings, usePortalInvoices } from "../hooks/useCustomerPortal";
import { derivePortalKpis } from "../lib/portalKpis";


function PortalDashboardSkeleton() {
  return (
    <PageContainer maxWidth="wide">
      <div role="status" className="space-y-6">
        <span className="sr-only">Cargando portal…</span>
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      </div>
    </PageContainer>
  );
}

function balanceColor(outstanding: number): string {
  return outstanding > 0 ? "text-destructive" : "";
}

export default function PortalDashboard() {
  const { data: customer, isLoading: customerLoading, isError: customerError, error: customerErrorValue, refetch: refetchCustomer } = usePortalCustomer();
  const { data: bookings, isLoading: bookingsLoading, isError: bookingsError, error: bookingsErrorValue, refetch: refetchBookings } = usePortalBookings();
  const { data: invoices, isLoading: invoicesLoading, isError: invoicesError, error: invoicesErrorValue, refetch: refetchInvoices } = usePortalInvoices();

  if (customerLoading || bookingsLoading || invoicesLoading) return <PortalDashboardSkeleton />;

  // A-01: NUNCA renderizar KPIs en 0 ni "sin datos" cuando una query falló —
  // el cliente externo podría ver un saldo $0 falso durante un outage.
  if (customerError || bookingsError || invoicesError) {
    return (
      <PageContainer maxWidth="wide">
        <PageHeader title="Mi Portal" />
        <QueryErrorState
          entity="tu información de cuenta"
          error={[customerErrorValue, bookingsErrorValue, invoicesErrorValue].find(Boolean)}
          onRetry={() => {
            void refetchCustomer();
            void refetchBookings();
            void refetchInvoices();
          }}
        />
      </PageContainer>
    );
  }

  const { invoiceList, activeBookings, unpaidInvoices, recentInvoices, outstanding, fxMissingCount } =
    derivePortalKpis(bookings, invoices);
  const welcome = customer?.name ? `Bienvenido, ${customer.name}` : "Bienvenido";
  // Oleada 3 (C-3/C-2): formato compacto para no truncar el saldo.
  const outstandingLabel = formatCompactCurrency(outstanding);


  return (
    <PageTransition>
      <PageContainer maxWidth="wide">
        <PageHeader title={welcome} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <KpiTile
            label="Rentas Activas"
            value={activeBookings.length}
            valueSize="lg"
            icon={CalendarDays}
            iconColor="text-primary"
          />
          <KpiTile
            label="Saldo Pendiente"
            value={<span className={balanceColor(outstanding)} title={formatCurrency(outstanding)}>{outstandingLabel}</span>}
            valueSize="lg"
            icon={ExpenseIcon}
            iconColor={outstanding > 0 ? "text-destructive" : "text-success"}
            hint={fxMissingCount > 0
              ? `No incluye ${countLabel(fxMissingCount, "factura", "facturas")} en moneda extranjera sin tipo de cambio registrado.`
              : undefined}
          />
          <KpiTile
            label="Total de Facturas"
            value={invoiceList.length}
            valueSize="lg"
            icon={InvoiceIcon}
            iconColor="text-info"
          />
        </div>

        <PortalUpcomingDues invoices={unpaidInvoices} />
        {activeBookings.length > 0 && <PortalBookingsCard bookings={activeBookings} />}
        {recentInvoices.length > 0 && <PortalRecentInvoicesCard invoices={recentInvoices} totalCount={invoiceList.length} />}
        {/* R7-FE-06 (N7-POR-02): cliente nuevo — orientación + siguiente paso. */}
        {activeBookings.length === 0 && invoiceList.length === 0 && (
          <EmptyState
            icon={CalendarDays}
            title="Aún no tienes rentas ni facturas."
            subtitle="Cuando tengas una renta activa aparecerá aquí. ¿Necesitas un montacargas? Solicita una cotización con tu ejecutivo de cuenta o contáctanos."
          />
        )}
      </PageContainer>
    </PageTransition>
  );
}
