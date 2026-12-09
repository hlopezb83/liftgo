import { useId, useState } from "react";
import { FormDialog } from "@/components/forms/FormDialog";
import { SignaturePad } from "@/components/forms/SignaturePad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isMissingOperationalEvidence } from "../lib/deliveryDetailHelpers";

type Props = {
  open: boolean;
  isPending?: boolean;
  onOpenChange: (open: boolean) => void;
  hoursReading: string;
  onHoursReadingChange: (value: string) => void;
  onComplete: (signature?: string, noEvidenceReason?: string) => void;
  /** R10 Bloque 4: horómetro de la entrega para bloquear valores menores. */
  minHours?: number | null;
  /** Bug 3: operador asignado; si existe, omitir firma no requiere justificar. */
  operatorName?: string | null;
  transportType?: string;
};

function transportLabel(type: string) {
  if (type === "pickup") return "recolección";
  return type === "return" ? "devolución" : "entrega";
}

function horometerHint(type: string, minHours: number) {
  return type === "pickup"
    ? `Lectura de entrega: ${minHours} h. La recolección no puede ser menor.`
    : `Última lectura: ${minHours} h. La lectura actual no puede ser menor.`;
}

function isBelowMinimum(reading: string, minHours: number | null | undefined) {
  const parsed = Number.parseFloat(reading);
  return Number.isFinite(parsed) && minHours != null && parsed < minHours;
}

function DeliverySignatureDialogBody({
  isPending,
  hoursReading,
  onHoursReadingChange,
  onComplete,
  minHours,
  operatorName,
  transportType,
}: Omit<Props, "open" | "onOpenChange"> & { isPending: boolean; transportType: string }) {
  const operationLabel = transportLabel(transportType);
  const hoursHintId = useId();
  const belowMin = isBelowMinimum(hoursReading, minHours);
  const hasOperator = !isMissingOperationalEvidence(operatorName);

  // Bug 3: completar sin firma NI operador exige una justificación breve.
  const [omitting, setOmitting] = useState(false);
  const [reason, setReason] = useState("");

  const handleSkipSignature = () => {
    if (isPending || belowMin) return;
    if (hasOperator) {
      // Hay operador asignado: el registro conserva evidencia operativa.
      onComplete();
      return;
    }
    setOmitting(true);
  };

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Solicite la firma del cliente para confirmar la {operationLabel}.
      </p>
      <div className="space-y-1.5 mt-3">
        <Label htmlFor="hours-reading">Lectura de Horómetro (horas)</Label>
        <Input
          id="hours-reading"
          disabled={isPending}
          type="number"
          step="0.1"
          min={minHours ?? 0}
          placeholder={minHours != null ? `Mínimo: ${minHours}` : "Ej: 1250.5"}
          value={hoursReading}
          onChange={(e) => onHoursReadingChange(e.target.value)}
          aria-invalid={belowMin}
          aria-describedby={minHours != null ? hoursHintId : undefined}
        />
        {minHours != null && (
          <p id={hoursHintId} className={`text-xs ${belowMin ? "text-destructive" : "text-muted-foreground"}`}>
            {horometerHint(transportType, minHours)}
          </p>
        )}
      </div>
      <div className="mt-3">
        <SignaturePad disabled={isPending} onSave={(base64) => !isPending && !belowMin && onComplete(base64)} />
      </div>
      {isPending && <p role="status" className="text-sm text-muted-foreground">Guardando transporte…</p>}
      {!omitting ? (
        <div className="mt-2">
          <Button
            variant="link"
            size="sm"
            className="h-auto whitespace-normal text-left text-muted-foreground"
            onClick={handleSkipSignature}
            disabled={isPending || belowMin}
          >
            {hasOperator ? `Completar ${operationLabel} sin firma` : "Continuar sin firma"}
          </Button>
          {hasOperator && <p className="text-xs text-muted-foreground">Se registrará como completada con el operador asignado.</p>}
        </div>
      ) : (
        <div className="mt-3 space-y-2 rounded-md border border-warning/40 bg-warning/10 p-3">
          <p className="text-sm font-medium">Se completará sin firma ni operador</p>
          <p className="text-xs text-muted-foreground">
            No hay evidencia operativa de esta {operationLabel}. Escribe quién la autorizó
            o por qué se registra así.
          </p>
          <Label htmlFor="no-evidence-reason" className="sr-only">Justificación</Label>
          <Textarea
            id="no-evidence-reason"
            disabled={isPending}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej: Autorizó el supervisor Juan Pérez por teléfono"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" disabled={isPending} onClick={() => setOmitting(false)}>
              Volver
            </Button>
            <Button
              size="sm"
              disabled={isPending || belowMin || !reason.trim()}
              onClick={() => !isPending && !belowMin && reason.trim() && onComplete(undefined, reason)}
            >
              Completar sin evidencia
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export function DeliverySignatureDialog({
  open,
  isPending = false,
  onOpenChange,
  hoursReading,
  onHoursReadingChange,
  onComplete,
  minHours,
  operatorName,
  transportType = "delivery",
}: Props) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} isPending={isPending} title="Firma del Cliente" width="lg">
      <DeliverySignatureDialogBody
        key={open ? "open" : "closed"}
        isPending={isPending}
        hoursReading={hoursReading}
        onHoursReadingChange={onHoursReadingChange}
        onComplete={onComplete}
        minHours={minHours}
        operatorName={operatorName}
        transportType={transportType}
      />
    </FormDialog>
  );
}
