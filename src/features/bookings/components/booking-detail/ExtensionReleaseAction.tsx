import { useState } from "react";
import { AdminCorrectionDialog } from "@/components/domain/AdminCorrectionDialog";
import { Button } from "@/components/ui/button";
import { useReleaseExtensionBilling } from "../../hooks/bookingActions/useBookingExtensions";

interface Props {
  extensionId: string;
  bookingId: string;
  disabled?: boolean;
}

/** Liberación auditada de una extensión cuya factura quedó cancelada. */
export function ExtensionReleaseAction({ extensionId, bookingId, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const release = useReleaseExtensionBilling();

  return (
    <>
      <Button size="sm" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
        Liberar para refacturar
      </Button>
      <AdminCorrectionDialog
        open={open}
        onOpenChange={setOpen}
        title="Liberar extensión para refacturar"
        description="La factura anterior está cancelada y se conserva en el historial de la reserva. Al liberar, los días de esta extensión vuelven a quedar por facturar."
        confirmLabel="Liberar extensión"
        isPending={release.isPending}
        onConfirm={({ reason }) => {
          release.mutate(
            { extension_id: extensionId, booking_id: bookingId, reason },
            { onSuccess: () => setOpen(false) },
          );
        }}
      />
    </>
  );
}
