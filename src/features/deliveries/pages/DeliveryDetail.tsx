import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { DetailPageHeader } from "@/components/layout/DetailPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserRole } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { notifySuccess } from "@/lib/ui/appFeedback";
import { DeliveryActions } from "../components/DeliveryActions";
import { DeliveryAdminCorrections } from "../components/DeliveryAdminCorrections";
import { DeliveryDetailBody } from "../components/DeliveryDetailBody";
import { DeliveryDetailDialogs } from "../components/DeliveryDetailDialogs";
import { RescheduleDeliveryDialog } from "../components/RescheduleDeliveryDialog";
import { useDeleteDelivery } from "../hooks/useDeliveries";
import { useDeliveryCompletion } from "../hooks/useDeliveryCompletion";
import { useDeliveryDetailData } from "../hooks/useDeliveryDetailData";
import { buildDeliverySubtitle, canDeleteDeliveryFor, computeHoursUsed } from "../lib/deliveryDetailHelpers";
import { canCorrectHistoricalDelivery, isHistoricallyReconciled } from "../lib/historicalReconciliation";

export default function DeliveryDetail() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigateTransition();
  const { deliveryQuery, bookingQuery, hasLinkedBooking, linkedBooking, siblingDeliveries, forklift } = useDeliveryDetailData(id);
  const { data: delivery, isLoading, isError, error, refetch } = deliveryQuery;
  const deleteDelivery = useDeleteDelivery();
  const { data: role } = useUserRole();
  const [editOpen, setEditOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const completion = useDeliveryCompletion(delivery, siblingDeliveries, linkedBooking, forklift);

  if (isLoading || (hasLinkedBooking && bookingQuery.isLoading)) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer>
        <QueryErrorState entity="la entrega" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }

  if (hasLinkedBooking && bookingQuery.isError) {
    return (
      <PageContainer>
        <QueryErrorState error={bookingQuery.error} entity="la reserva vinculada" onRetry={() => { void bookingQuery.refetch(); }} />
      </PageContainer>
    );
  }

  if (!delivery) {
    return (
      <PageContainer>
        <EmptyState
          title="Entrega no encontrada"
          actionLabel="Volver"
          onAction={() => navigate("/deliveries")}
        />
      </PageContainer>
    );
  }

  const handleDelete = () => {
    if (deleteDelivery.isPending) return;
    deleteDelivery.mutate(delivery.id, {
      onSuccess: () => { notifySuccess("Entrega eliminada"); navigate("/deliveries"); },
    });
  };

  return (
    <>
      <PageContainer>
        <DetailPageHeader
          title={delivery.delivery_number}
          subtitle={buildDeliverySubtitle(forklift?.name, delivery.type)}
          badges={<StatusBadge status={delivery.status} />}
          backTo="/deliveries"
          actions={
            <div className="flex flex-wrap gap-2">
              {canCorrectHistoricalDelivery(delivery, role) && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setCorrectOpen(true)}>Corregir fecha</Button>
                  <Button variant="outline" size="sm" className="text-destructive" onClick={() => setVoidOpen(true)}>Anular</Button>
                </>
              )}
              {!isHistoricallyReconciled(delivery) && <DeliveryActions
                status={delivery.status}
                type={delivery.type}
                number={delivery.delivery_number}
                canDelete={canDeleteDeliveryFor(delivery.status, role)}
                isDeleting={deleteDelivery.isPending}
                onEdit={() => setEditOpen(true)}
                onComplete={() => completion.setSignatureOpen(true)}
                onDelete={handleDelete}
              />}
            </div>
          }
        />

        <DeliveryDetailBody
          delivery={delivery}
          forkliftName={forklift?.name}
          forkliftModel={forklift?.model}
          hoursUsed={computeHoursUsed(delivery.booking_id, siblingDeliveries)}
          linkedBooking={linkedBooking}
        />
      </PageContainer>

      <DeliveryDetailDialogs
        signatureOpen={completion.signatureOpen}
        isCompleting={completion.isPending}
        setSignatureOpen={completion.setSignatureOpen}
        hoursReading={completion.hoursReading}
        setHoursReading={completion.setHoursReading}
        onComplete={completion.markComplete}
        pickupPrompt={completion.pickupPrompt}
        onPickupClose={() => completion.setPickupPrompt(null)}
        minHours={completion.minHours}
        operatorName={delivery.driver_name}
        transportType={delivery.type}
      />
      {editOpen && (
        <RescheduleDeliveryDialog
          delivery={delivery}
          linkedBooking={linkedBooking}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
      <DeliveryAdminCorrections
        delivery={delivery}
        correctOpen={correctOpen}
        setCorrectOpen={setCorrectOpen}
        voidOpen={voidOpen}
        setVoidOpen={setVoidOpen}
      />
    </>
  );
}
