import { useLocation, useParams } from "@tanstack/react-router";
import { useId } from "react";
import { NotesCard } from "@/components/domain/NotesCard";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { UserPlus, EditIcon, DeleteIcon, FileDown } from "@/components/icons";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasFinancialAccess, useHasModuleAccess, useUserRole } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { RoleGuard } from "@/layouts/RoleGuard";
import { getCustomerListBackTo } from "@/lib/navigation/customerInvoiceOrigins";
import type { AppRole } from "@/lib/rbac";
import { notifyError, notifySuccess } from "@/lib/ui/appFeedback";
import { CustomerBookingsHistory } from "../components/customer-detail/CustomerBookingsHistory";
import { CustomerContactCard } from "../components/customer-detail/CustomerContactCard";
import { CustomerDeleteDialog } from "../components/customer-detail/CustomerDeleteDialog";
import { CustomerFinancialSummary } from "../components/customer-detail/CustomerFinancialSummary";
import { CustomerInviteDialog } from "../components/customer-detail/CustomerInviteDialog";
import { CustomerInvoicesList } from "../components/customer-detail/CustomerInvoicesList";
import { CustomerProfitabilityCard } from "../components/customer-detail/CustomerProfitabilityCard";
import { CustomerFormDialog } from "../components/CustomerFormDialog";
import { useCustomerDetailPage } from "../hooks/useCustomerDetailPage";

function customerSubtitle(customer: { name: string; company?: string | null; rfc?: string | null }): string | undefined {
  const company = (customer.company ?? "").trim();
  const isRedundant = company === "" || company.toLowerCase() === customer.name.trim().toLowerCase();
  if (!isRedundant) return company;
  const rfc = (customer.rfc ?? "").trim();
  return rfc === "" ? undefined : `RFC ${rfc}`;
}

type FinancialState = Pick<ReturnType<typeof useCustomerDetailPage>, "summaryReady" | "profitability" | "totalInvoiced" | "totalPaid" | "outstanding">;

function SummaryActionNote({ id, s }: { id: string; s: ReturnType<typeof useCustomerDetailPage> }) {
  const canRetry = s.summaryIsError && !s.summaryFetching;
  return (
    <div className="basis-full text-xs text-muted-foreground">
      <span id={id} role="status">{canRetry ? "Reintenta cargar el resumen para continuar." : "Cargando resumen…"}</span>
      {canRetry && (
        <Button type="button" variant="link" size="sm" onClick={() => { void s.refetchSummary(); }}>
          Reintentar resumen
        </Button>
      )}
    </div>
  );
}

function CustomerFinancialCards({ s, visible }: { s: FinancialState; visible: boolean }) {
  if (!visible) return null;
  return <>
    {s.summaryReady && <div className={s.profitability ? undefined : "sm:col-span-2"}>
      <CustomerFinancialSummary totalInvoiced={s.totalInvoiced} totalPaid={s.totalPaid} outstanding={s.outstanding} />
    </div>}
    {s.profitability && <CustomerProfitabilityCard
      revenue={s.profitability.revenue} maintenance_cost={s.profitability.maintenance_cost}
      gross_margin={s.profitability.gross_margin} margin_percent={s.profitability.margin_percent}
    />}
  </>;
}

const CUSTOMER_ADMIN_ROLES: AppRole[] = ["admin", "administrativo"];

function CustomerHeaderActions({ s, canSeeFinancials, onExportStatement }: {
  s: ReturnType<typeof useCustomerDetailPage>;
  canSeeFinancials: boolean;
  onExportStatement: () => Promise<void>;
}) {
  const { data: role } = useUserRole();
  const hasFullCustomerAccess = useHasModuleAccess("Clientes", "full");
  const canArchive = hasFullCustomerAccess && (role === "admin" || role === "administrativo");
  const summaryNoteId = useId();
  const waitingForSummary = (canSeeFinancials || canArchive) && !s.summaryActionsReady;
  const summaryDescriptionId = waitingForSummary ? summaryNoteId : undefined;
  return (
    <>
      {canSeeFinancials && <Button variant="outline" size="sm" disabled={!s.summaryActionsReady} aria-describedby={summaryDescriptionId} onClick={onExportStatement}>
        <FileDown className="h-4 w-4 mr-2" /> Estado de Cuenta
      </Button>}
      {/* R7 Bloque 8: matriz (read/full). Editar exige full; Archivar/Invitar exigen admin/administrativo. */}
      <RoleGuard module="Clientes" minAccess="full" fallback={null}>
        <Button variant="outline" size="sm" onClick={() => s.setEditOpen(true)}>
          <EditIcon className="h-4 w-4 mr-2" /> Editar
        </Button>
      </RoleGuard>
      <RoleGuard module="Clientes" minAccess="full" allowedRoles={CUSTOMER_ADMIN_ROLES} fallback={null}>
        <Button variant="destructive" size="sm" disabled={!s.summaryActionsReady} aria-describedby={summaryDescriptionId} onClick={() => s.setDeleteOpen(true)}>
          <DeleteIcon className="h-4 w-4 mr-2" /> Archivar
        </Button>
      </RoleGuard>
      {!s.hasPortalAccess && (
        <RoleGuard module="Clientes" minAccess="full" allowedRoles={CUSTOMER_ADMIN_ROLES} fallback={null}>
          <Button variant="outline" onClick={() => s.setInviteOpen(true)}>
            <UserPlus className="h-4 w-4 mr-2" /> Invitar al Portal
          </Button>
        </RoleGuard>
      )}
      {s.hasPortalAccess && (
        <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded">Acceso al portal activo</span>
      )}
      {waitingForSummary && <SummaryActionNote id={summaryNoteId} s={s} />}
    </>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams({ strict: false });
  const canSeeFinancials = useHasFinancialAccess();
  const navigate = useNavigateTransition();
  const listBackTo = getCustomerListBackTo(useLocation({ select: (loc) => loc.state }));
  const s = useCustomerDetailPage(id);

  const handleExportStatement = async () => {
    if (!canSeeFinancials || !s.summaryActionsReady || !s.summary || !s.customer) return;
    try {
      const { exportCustomerStatementPdf } = await import("@/lib/pdf/customerStatement");
      await exportCustomerStatementPdf({ customer: s.customer, summary: s.summary });
      notifySuccess("Estado de cuenta generado");
    } catch (err) {
      notifyError({ error: err, title: "No se pudo generar el PDF" });
    }
  };

  if (s.isLoading) return <PageContainer><Skeleton className="h-96" /></PageContainer>;
  // E3: un fallo de red/RLS ya no se disfraza de "Cliente no encontrado".
  if (s.isError) {
    return (
      <PageContainer>
        <QueryErrorState entity="el cliente" error={s.error} onRetry={() => { void s.refetch(); }} />
      </PageContainer>
    );
  }
  if (!s.customer) {
    return (
      <PageContainer>
        <EmptyState
          title="Cliente no encontrado"
          actionLabel="Volver"
          onAction={() => navigate(listBackTo ?? "/customers")}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="wide">
      <DetailPageHeader
        title={s.customer.name}
        // R14-FE-04: si la empresa repite el nombre del contacto, el subtítulo
        // duplicaba el título; en ese caso se muestra el RFC como metadato útil.
        subtitle={customerSubtitle(s.customer)}
        backTo={listBackTo ?? "/customers"}
        restoreListFilters={!listBackTo}
        actions={<CustomerHeaderActions s={s} canSeeFinancials={canSeeFinancials} onExportStatement={handleExportStatement} />}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
        <CustomerContactCard customer={s.customer} />
        <CustomerFinancialCards s={s} visible={canSeeFinancials} />
      </div>

      {s.summaryIsError ? <QueryErrorState entity="el resumen del cliente" error={s.summaryError}
        isRetrying={s.summaryFetching} onRetry={() => { void s.refetchSummary(); }} />
        : s.summaryLoading && <div role="status" aria-label="Cargando resumen del cliente"><Skeleton className="h-48" /><span className="sr-only">Cargando resumen del cliente…</span></div>}
      {s.summaryReady && <CustomerBookingsHistory bookings={s.bookings} />}
      {/* R6-FE-04a: la lista se auto-oculta cuando el rol tiene Facturas=none
          (ver CustomerInvoicesList). */}
      {canSeeFinancials && s.summaryReady && <CustomerInvoicesList invoices={s.invoices} />}

      {s.customer.notes && <NotesCard value={s.customer.notes} readOnly />}

      <CustomerFormDialog
        key={s.customer.id}
        open={s.editOpen}
        onOpenChange={s.setEditOpen}
        initialData={s.editInitialData}
        isEdit
        isPending={s.updateCustomer.isPending}
        onSubmit={s.handleEditSubmit}
      />

      <CustomerDeleteDialog
        open={s.deleteOpen && s.summaryActionsReady}
        onOpenChange={s.setDeleteOpen}
        customerName={s.customer.name}
        bookingsCount={s.bookings.length}
        invoicesCount={s.invoices.length}
        outstanding={s.outstanding}
        activeBookingsCount={s.activeBookingsCount}
        serverBlock={s.archiveBlock}
        isPending={s.deleteCustomer.isPending}
        onDelete={() => { if (s.summaryActionsReady) s.handleDelete(s.activeBookingsCount); }}
      />

      <CustomerInviteDialog
        open={s.inviteOpen}
        onOpenChange={s.setInviteOpen}
        customerName={s.customer.name}
        isPending={s.inviteCustomer.isPending}
        onInvite={s.handleInvite}
        inviteResult={s.inviteResult}
        onClearResult={() => s.setInviteResult(null)}
      />

    </PageContainer>
  );
}
