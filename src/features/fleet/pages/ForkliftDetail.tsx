// eslint-disable-next-line liftgo/no-unwrapped-navigation
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { NotesCard } from "@/components/domain/NotesCard";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { Edit, DeleteIcon } from "@/components/icons";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { computeFleetAvailability, deriveForkliftDisplayStatus } from "@/features/availability";
import { useBookings } from "@/features/bookings";
import { DamagePhotosSection } from "@/features/damage";
import { useMaintenanceLogs } from "@/features/maintenance";
import { useHasModuleAccess } from "@/features/users";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { useServerTodayMty } from "@/hooks/useServerTodayMty";
import { RoleGuard } from "@/layouts/RoleGuard";
import { useParams } from "@/lib/router-compat";
import { notifySuccess } from "@/lib/ui/appFeedback";
import { cn } from "@/lib/utils";
import { EquipmentAvailabilityLookup } from "../components/EquipmentAvailabilityLookup";
import { DocumentAttachments } from "../components/forklift-detail/DocumentAttachments";
import { ForkliftBookingsList } from "../components/forklift-detail/ForkliftBookingsList";
import { ForkliftFinancialCard } from "../components/forklift-detail/ForkliftFinancialCard";
import { ForkliftHourometerHistory } from "../components/forklift-detail/ForkliftHourometerHistory";
import { ForkliftMaintenanceList } from "../components/forklift-detail/ForkliftMaintenanceList";
import { ForkliftRatesCard } from "../components/forklift-detail/ForkliftRatesCard";
import { ForkliftSpecsCard } from "../components/forklift-detail/ForkliftSpecsCard";
import { ForkliftStatusHistory } from "../components/forklift-detail/ForkliftStatusHistory";
import { StatusChangeCard } from "../components/forklift-detail/StatusChangeCard";
import { useForkliftFinancials } from "../hooks/forklifts/useForkliftFinancials";
import { useForkliftLocation } from "../hooks/forklifts/useForkliftLocation";
import { useForklift, useDeleteForklift, useStatusLogs } from "../hooks/forklifts/useForklifts";
import { useCanSeeFinancialCosts } from "../hooks/useCanSeeFinancialCosts";

function FinancialAccessGuard({ canViewFinancials, children }: { canViewFinancials: boolean; children: ReactNode }) {
  if (!canViewFinancials) return null;
  return children;
}

function ForkliftAvailabilityBadge({ status, unverified }: { status: string; unverified: boolean }) {
  if (unverified && status === "available") return <Badge variant="outline">Disponibilidad sin verificar</Badge>;
  return <><StatusBadge status={status} />{unverified && <span className="text-xs text-muted-foreground">Reservas sin verificar</span>}</>;
}

function hasUnverifiedBookings(query: { data: unknown; isPending: boolean; isError: boolean; isFetching: boolean }) {
  return query.data === undefined || query.isPending || query.isError || query.isFetching;
}

export default function ForkliftDetail() {
  const canUploadDamagePhotos = useHasModuleAccess("Daños", "full");
  const canSeeCosts = useCanSeeFinancialCosts();
  const { id } = useParams();
  const navigate = useNavigateTransition();
  const { data: forklift, isLoading, isError, refetch } = useForklift(id);
  const { data: logs, isLoading: logsLoading, isError: logsError, isFetching: logsFetching, refetch: refetchLogs } = useStatusLogs(id);
  const bookingsQuery = useBookings(id);
  const { data: bookings, isPending: bookingsPending, isError: bookingsError, isFetching: bookingsFetching, refetch: refetchBookings } = bookingsQuery;
  const bookingsUnverified = hasUnverifiedBookings(bookingsQuery);
  const maintenanceQuery = useMaintenanceLogs(id);
  // R9-FE: mismo criterio operativo que FleetPage — el `status` crudo se
  // desincroniza (available con reserva vigente, o rented sin ella). El badge
  // del detalle debe reflejar la disponibilidad derivada, no el status crudo.
  const todayYmd = useServerTodayMty();
  const availability = forklift && bookings && !bookingsUnverified ? computeFleetAvailability([forklift], bookings, todayYmd) : null;
  const displayStatus = deriveForkliftDisplayStatus(forklift, availability);
  const financialQuery = useForkliftFinancials(id);
  const { data: financials, canViewFinancials } = financialQuery;
  const { data: locationData, isError: locationError } = useForkliftLocation(id);
  const deleteForklift = useDeleteForklift();
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isLoading) return <PageContainer><Skeleton className="h-96" /></PageContainer>;
  if (isError) {
    return (
      <PageContainer>
        <QueryErrorState entity="el montacargas" onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }
  if (!forklift) {
    return (
      <PageContainer>
        <EmptyState
          title="Montacargas no encontrado"
          actionLabel="Volver"
          onAction={() => navigate("/fleet")}
        />
      </PageContainer>
    );
  }

  const handleDelete = () => {
    deleteForklift.mutate(forklift.id, {
      onSuccess: () => { notifySuccess("Montacargas archivado"); navigate("/fleet"); },
    });
  };

  return (
    <PageContainer maxWidth="wide">
      <DetailPageHeader
        title={forklift.name}
        subtitle={`${forklift.model} — ${forklift.manufacturer}`}
        backTo="/fleet"
        badges={<ForkliftAvailabilityBadge status={displayStatus ?? forklift.status} unverified={bookingsUnverified} />}
        actions={
          <>
            <RoleGuard module="Flota" minAccess="full" fallback={null}>
              <Button asChild variant="outline" size="sm">
                <Link to="/fleet/$id/edit" params={{ id: forklift.id }}>
                  <Edit className="h-4 w-4 mr-1" /> Editar
                </Link>
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
                <DeleteIcon className="h-4 w-4 mr-1" /> Archivar
              </Button>
              <ConfirmDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                title={`¿Archivar ${forklift.name}?`}
                description="El montacargas se ocultará de los listados activos pero se conservará el historial completo (bookings, mantenimientos, daños) para reportes y auditoría. No se puede archivar si tiene reservas activas."
                confirmLabel="Archivar"
                destructive
                onConfirm={handleDelete}
              />
            </RoleGuard>
          </>
        }
      />
      <EquipmentAvailabilityLookup equipment={[forklift]} />
      <div className={cn("grid grid-cols-1 items-start gap-4 sm:gap-6", canSeeCosts ? "sm:grid-cols-2 lg:grid-cols-3" : "lg:grid-cols-2")}>
        <ForkliftSpecsCard forklift={forklift} currentLocation={locationData} locationError={locationError} />
        <ForkliftRatesCard forklift={forklift} />
      </div>

      <FinancialAccessGuard canViewFinancials={canViewFinancials}>
        <ForkliftFinancialCard financials={financials} isLoading={financialQuery.isLoading}
          isError={financialQuery.isError} isSuccess={financialQuery.isSuccess} isFetching={financialQuery.isFetching}
          error={financialQuery.error} onRetry={() => { void financialQuery.refetch(); }} />
      </FinancialAccessGuard>

      {forklift.notes && (
        <NotesCard value={forklift.notes} readOnly />
      )}

      <RoleGuard module="Flota" minAccess="full" fallback={null}>
        <StatusChangeCard forkliftId={forklift.id} currentStatus={forklift.status} />
      </RoleGuard>
      <ForkliftBookingsList bookings={bookings} isPending={bookingsPending} isError={bookingsError} isFetching={bookingsFetching} onRetry={() => { void refetchBookings(); }} />
      <ForkliftMaintenanceList logs={maintenanceQuery.data} isLoading={maintenanceQuery.isLoading}
        isError={maintenanceQuery.isError} isSuccess={maintenanceQuery.isSuccess} isFetching={maintenanceQuery.isFetching}
        error={maintenanceQuery.error} onRetry={() => { void maintenanceQuery.refetch(); }} />
      <FinancialAccessGuard canViewFinancials={canViewFinancials}>
        {financials && <ForkliftHourometerHistory history={financials.hourometer_history} />}
      </FinancialAccessGuard>
      {id && <DamagePhotosSection entityType="damage_forklift" entityId={id} title="Fotos de Daño" showUploader={canUploadDamagePhotos} />}
      {id && <DocumentAttachments entityType="forklift" entityId={id} accessModule="Flota" />}
      <ForkliftStatusHistory logs={logs || []} isLoading={logsLoading} isError={logsError} isFetching={logsFetching} onRetry={() => { void refetchLogs(); }} />
    </PageContainer>
  );
}
