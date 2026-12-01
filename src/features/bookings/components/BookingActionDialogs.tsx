import { StatusBadge } from "@/components/feedback/StatusBadge";
import { DatePickerField } from "@/components/forms/DatePickerField";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { WarnIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useHasFinancialAccess } from "@/features/users";
import { formatDateMty, toYMD } from "@/lib/format/dateFormats";
import { formatDateRange } from "@/lib/utils";
import { BOOKING_STATUS_LABELS, getValidTransitions } from "../hooks/bookingActions/useBookingActionsLogic";
import { extensionBillableRange } from "../lib/extensionBilling";
import { BookingExtensionEstimate } from "./BookingExtensionEstimate";
import type { BookingExtensionPreview } from "../hooks/bookingActions/useExtendBookingPreview";
import type { BookingWithForklift } from "../hooks/useBookings";
import { useId, type ComponentProps } from "react";

interface StatusChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentStatus: string;
  newStatus: string;
  setNewStatus: (s: string) => void;
  isPending?: boolean;
  onConfirm: () => void;
  onCloseAutoFocus?: ComponentProps<typeof FormDialog>["onCloseAutoFocus"];
}

export function BookingStatusChangeDialog({
  open, onOpenChange, currentStatus, newStatus, setNewStatus, isPending = false, onConfirm, onCloseAutoFocus,
}: StatusChangeDialogProps) {
  const statusSelectId = useId();
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} isPending={isPending} title="Cambiar Estatus de Reserva" onCloseAutoFocus={onCloseAutoFocus}>
      <div className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground mb-1">Estatus actual</p>
          <StatusBadge status={currentStatus} />
        </div>
        <div>
          <Label htmlFor={statusSelectId} className="block text-sm text-muted-foreground mb-1">Nuevo estatus</Label>
          <Select value={newStatus} onValueChange={setNewStatus}>
            <SelectTrigger id={statusSelectId}><SelectValue placeholder="Seleccionar estatus" /></SelectTrigger>
            <SelectContent>
              {getValidTransitions(currentStatus).map((s) => (
                <SelectItem key={s} value={s}>{BOOKING_STATUS_LABELS[s] || s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {/* D3-r3: la advertencia FE2-12 queda como nota — la acción "Completar"
            se retiró del selector; el cierre siempre ocurre en Devoluciones. */}
        {currentStatus === "confirmed" && (
          <Alert>
            <WarnIcon className="h-4 w-4" />
            <AlertDescription>
              Para completar una renta usa el flujo de Devoluciones y Revisión:
              la inspección del retorno es quien marca la reserva como completada
              y libera el montacargas.
            </AlertDescription>
          </Alert>
        )}

        <FormDialogFooter>
          <FormDialogCancelButton disabled={isPending} onCancel={() => onOpenChange(false)} />
          <Button onClick={onConfirm} disabled={isPending || !newStatus || newStatus === currentStatus}>
            Confirmar Cambio
          </Button>
        </FormDialogFooter>
      </div>
    </FormDialog>
  );
}

interface ExtendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentEndDate: string;
  newEndDate: Date | undefined;
  setNewEndDate: (d: Date | undefined) => void;
  extendPreview: BookingExtensionPreview | null;
  isPending: boolean;
  onExtend: () => void;
  recurringBilling?: boolean | null;
  onCloseAutoFocus?: ComponentProps<typeof FormDialog>["onCloseAutoFocus"];
}

function extensionDateState(currentEndDate: string, newEndDate: Date | undefined) {
  const validNewDate = newEndDate && Number.isFinite(newEndDate.getTime()) ? newEndDate : undefined;
  const endYmd = toYMD(validNewDate);
  const range = endYmd ? extensionBillableRange(currentEndDate, endYmd) : null;
  const dateError = newEndDate && !validNewDate
    ? "Selecciona una fecha válida."
    : newEndDate && !range ? "La nueva fecha debe ser posterior al fin actual." : undefined;
  return { validNewDate, endYmd, range, dateError };
}

export function BookingExtendDialog({
  open, onOpenChange, currentEndDate, newEndDate, setNewEndDate, extendPreview, isPending, onExtend, recurringBilling = false, onCloseAutoFocus,
}: ExtendDialogProps) {
  const canSeeFinancials = useHasFinancialAccess();
  const { validNewDate, endYmd, range, dateError } = extensionDateState(currentEndDate, newEndDate);
  return (
    <FormDialog
      isPending={isPending}
      open={open}
      onOpenChange={onOpenChange}
      title="Extender Reserva"
      description={canSeeFinancials ? "Revisa el periodo adicional y su costo estimado." : "Revisa el periodo adicional de la reserva."}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-sm">
          <div className="min-w-0"><dt className="text-muted-foreground">Fin actual</dt><dd className="font-medium">{formatDateMty(currentEndDate)}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">Nuevo fin</dt><dd className="font-medium">{endYmd ? formatDateMty(endYmd) : "Por seleccionar"}</dd></div>
        </dl>
        <fieldset disabled={isPending} className="min-w-0">
          <DatePickerField label="Nueva Fecha de Fin" date={validNewDate} onSelect={setNewEndDate} required invalidateOnPartial error={dateError} />
        </fieldset>
        {range && (
          <p className="text-sm">
            <span className="font-medium">{range.days} {range.days === 1 ? "día adicional" : "días adicionales"}</span>
            <span className="block text-muted-foreground">Del {formatDateMty(range.start)} al {formatDateMty(range.end)}, ambos incluidos.</span>
          </p>
        )}
        {canSeeFinancials && (
          <>
            {recurringBilling && (
              <p className="text-sm text-muted-foreground">
                Los días adicionales de esta reserva se incluyen al generar el borrador del periodo mensual correspondiente.
              </p>
            )}
            {range && extendPreview && <BookingExtensionEstimate preview={extendPreview} recurringBilling={recurringBilling} />}
            {range && !extendPreview && <p className="text-sm text-muted-foreground">No hay una estimación disponible para este periodo.</p>}
          </>
        )}

        <FormDialogFooter>
          <FormDialogCancelButton disabled={isPending} onCancel={() => onOpenChange(false)} />
          <Button onClick={onExtend} disabled={isPending || !range}>Extender</Button>
        </FormDialogFooter>
      </div>
    </FormDialog>
  );
}

interface CancelBookingDialogProps {
  booking: BookingWithForklift;
  open: boolean;
  reason: string;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onReasonChange: (reason: string) => void;
  onConfirm: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}

export function CancelBookingDialog({
  booking, open, reason, isPending, onOpenChange, onReasonChange, onConfirm, onCloseAutoFocus,
}: CancelBookingDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>¿Cancelar esta reserva?</DialogTitle>
          <DialogDescription>
            Se cancelará la reserva de {booking.customer_name || "este cliente"} ({formatDateRange(booking.start_date, booking.end_date)}). Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cancel-reason">Motivo (opcional)</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            placeholder="Ej. cliente reprogramó, cambio de equipo, error de captura…"
            rows={3}
            maxLength={500}
          />
          <p className="text-xs text-muted-foreground">Se registrará en la bitácora del equipo.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={isPending} onClick={() => onOpenChange(false)}>Volver</Button>
          <Button variant="destructive" disabled={isPending} onClick={onConfirm}>Cancelar Reserva</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
