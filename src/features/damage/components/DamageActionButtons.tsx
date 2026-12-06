import { BlockedActionButton } from "@/components/feedback/BlockedActionButton";
import { MaintenanceIcon, InvoiceIcon, SuccessIcon, DeleteIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";

interface DamageActionPermissions {
  canManageDamage: boolean;
  canMarkReportedRepaired?: boolean;
  showArchive?: boolean;
  canChargeDamage: boolean;
  canArchive: boolean;
  canCharge: boolean;
  /** Permite cerrar reparaciones históricas facturadas antes del guard atómico. */
  needsRepairCompletion?: boolean;
}

interface DamageActionBlocks {
  costMissing: boolean;
  damageBlockReason?: string;
  chargeBlockReason?: string;
  /** Bloqueo explicable de archivado (daño aún abierto). */
  archiveBlock?: BusinessBlock | null;
}

interface DamageActionPending {
  creatingWorkOrder: boolean;
  updating: boolean;
  archiving: boolean;
}

interface DamageActionHandlers {
  onCreateWorkOrder: () => void;
  onMarkRepaired: () => void;
  onCreateInvoice: () => void;
  onArchive: () => void;
}

interface DamageActionButtonsProps {
  status: string;
  permissions: DamageActionPermissions;
  blocks: DamageActionBlocks;
  pending: DamageActionPending;
  actions: DamageActionHandlers;
}


function showMarkRepaired(status: string, canMarkReported: boolean, needsRepairCompletion: boolean) {
  return status === "in_repair" || (status === "reported" && canMarkReported) || needsRepairCompletion;
}

/** Botonera pura del panel de daños (sin lógica de permisos ni mutaciones). */
export function DamageActionButtons({
  status,
  permissions,
  blocks,
  pending,
  actions,
}: DamageActionButtonsProps) {
  const {
    canManageDamage,
    canMarkReportedRepaired = true,
    showArchive = true,
    canChargeDamage,
    canArchive,
    canCharge,
    needsRepairCompletion = false,
  } = permissions;
  const { costMissing, damageBlockReason, chargeBlockReason, archiveBlock = null } = blocks;
  const { creatingWorkOrder: isCreatingWorkOrder, updating: isUpdating, archiving: isArchiving } = pending;
  const { onCreateWorkOrder, onMarkRepaired, onCreateInvoice, onArchive } = actions;
  return (
    <>
      {status === "reported" && (
        <span title={damageBlockReason}>
          <Button variant="ghost" size="sm" onClick={onCreateWorkOrder} disabled={!canManageDamage || isCreatingWorkOrder}>
            <MaintenanceIcon className="h-3.5 w-3.5 mr-1" />Reparar
          </Button>
        </span>
      )}
      {/* Un daño reportado puede repararse internamente sin OT. Para históricos
          facturados antes del guard, el mismo control sella repaired_at sin
          perder el vínculo de facturación. */}
      {showMarkRepaired(status, canMarkReportedRepaired, needsRepairCompletion) && (
        <span title={damageBlockReason}>
          <Button variant="ghost" size="sm" onClick={onMarkRepaired} disabled={!canManageDamage || isUpdating}>
            <SuccessIcon className="h-3.5 w-3.5 mr-1" />Marcar reparado
          </Button>
        </span>
      )}
      {canCharge && (
        <span title={chargeBlockReason}>
          <Button variant="ghost" size="sm" onClick={onCreateInvoice} disabled={costMissing || !canChargeDamage}>
            <InvoiceIcon className="h-3.5 w-3.5 mr-1" />Cobrar
          </Button>
        </span>
      )}
      {/* El bloqueo de archivado (daño aún abierto) usa la primitiva compartida;
          el permiso de rol se sigue manejando con `canManageDamage`. */}
      {showArchive && <BlockedActionButton
        variant="ghost"
        size="sm"
        block={archiveBlock}
        disabled={!canManageDamage || !canArchive || isArchiving}
        onClick={onArchive}
      >
        <DeleteIcon className="h-3.5 w-3.5 mr-1" />Archivar
      </BlockedActionButton>}

    </>
  );
}

interface DamageBlockReasonsProps {
  status: string;
  showCharge: boolean;
  damageBlockReason?: string;
  chargeBlockReason?: string;
  archiveBlockReason?: string;
}

/**
 * GUI-FE-06c (G-UX-09) + R6-FE-01: razones de bloqueo siempre visibles,
 * no sólo como tooltip del botón deshabilitado.
 */
export function DamageBlockReasons({
  status,
  showCharge,
  damageBlockReason,
  chargeBlockReason,
  archiveBlockReason,
}: DamageBlockReasonsProps) {
  const reasons = [
    archiveBlockReason,
    status !== "invoiced" ? damageBlockReason : undefined,
    showCharge ? chargeBlockReason : undefined,
  ].filter((r): r is string => !!r);

  return (
    <>
      {reasons.map((reason) => (
        <p key={reason} className="basis-full text-xs text-muted-foreground">{reason}</p>
      ))}
    </>
  );
}
