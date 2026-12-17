import { SpinnerIcon, OpenLinkIcon } from "@/components/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ReconciliationBadge, type ReconciliationStatus } from "@/features/bank-reconciliation";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { openStoredFile } from "@/lib/storage/openStorageFile";
import { useSupplierPaymentActions } from "../hooks/useSupplierPaymentActions";
import { PAYMENT_METHOD_LABELS } from "../lib/supplierBillConstants";
import { SupplierPaymentDeleteButton } from "./SupplierPaymentDeleteButton";
import { SupplierPaymentRejectDialog } from "./SupplierPaymentRejectDialog";
import { SupplierPaymentRepSection } from "./SupplierPaymentRepSection";
import { UploadSupplierRepDialog } from "./UploadSupplierRepDialog";
import type { SupplierPayment } from "../hooks/useSupplierBill";

const RECEIPTS_BUCKET = "supplier-payment-receipts";

interface Props {
  payment: SupplierPayment;
  billId: string;
  currency: string;
  billCancelled?: boolean;
  reconciliationStatus?: ReconciliationStatus | null;
  skipReconciliationQuery?: boolean;
}

function PaymentHeader({
  p,
  currency,
  reconciliationStatus,
  skipReconciliationQuery = false,
}: {
  p: SupplierPayment;
  currency: string;
  reconciliationStatus?: ReconciliationStatus | null;
  skipReconciliationQuery?: boolean;
}) {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="font-medium">{formatDateMty(p.payment_date)}</span>
        <span className="font-mono font-bold">{formatCurrencyWithCode(Number(p.amount), currency)}</span>
      </div>
      <ReconciliationBadge
        supplierPaymentId={p.id}
        status={reconciliationStatus}
        skipQuery={skipReconciliationQuery}
      />
      <p className="text-muted-foreground">
        {p.payment_method ? PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method : "—"}
        {p.reference && <> · ref. {p.reference}</>}
        {p.bank_account && <> · {p.bank_account}</>}
      </p>
      {p.receipt_url && (
        <button
          type="button"
          onClick={() => openStoredFile(RECEIPTS_BUCKET, String(p.receipt_url))}
          className="text-primary inline-flex items-center gap-1 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Comprobante <OpenLinkIcon className="h-3 w-3" />
        </button>
      )}
    </>
  );
}

export function SupplierPaymentRow({
  payment: p,
  billId,
  currency,
  billCancelled = false,
  reconciliationStatus,
  skipReconciliationQuery = false,
}: Props) {
  const a = useSupplierPaymentActions(p, billId, billCancelled, {
    reconciliationStatus,
    skipReconciliationQuery,
  });
  const anyPending = a.reject.isPending || a.reset.isPending || a.deletePayment.isPending;

  return (
    <div className="rounded-md border p-2 text-xs space-y-1">
      <PaymentHeader
        p={p}
        currency={currency}
        reconciliationStatus={reconciliationStatus}
        skipReconciliationQuery={skipReconciliationQuery}
      />

      <SupplierPaymentRepSection
        payment={p}
        repStatus={a.repStatus}
        canAct={a.canAct}
        rejectPending={a.reject.isPending}
        resetPending={a.reset.isPending}
        onUpload={() => a.setUploadOpen(true)}
        onReject={() => a.setRejectOpen(true)}
        onReset={() => a.setResetOpen(true)}
      />

      {anyPending && <SpinnerIcon className="h-3 w-3 animate-spin text-muted-foreground" />}

      {a.isAdmin && (
        <SupplierPaymentDeleteButton
          canDelete={a.canDelete}
          deleteBlock={a.deleteBlock}
          isPending={a.deletePayment.isPending}
          onClick={() => a.setDeleteOpen(true)}
        />
      )}

      <UploadSupplierRepDialog
        open={a.uploadOpen}
        onOpenChange={a.setUploadOpen}
        paymentId={p.id}
        billId={billId}
        paymentAmountLabel={formatCurrencyWithCode(Number(p.amount), currency)}
      />

      <SupplierPaymentRejectDialog
        open={a.rejectOpen}
        onOpenChange={a.setRejectOpen}
        onConfirm={a.confirmReject}
        pending={a.reject.isPending}
      />

      <ConfirmDialog
        open={a.resetOpen}
        onOpenChange={a.setResetOpen}
        title="Reiniciar REP"
        description="Esto regresa el REP a pendiente y borra los archivos cargados. ¿Continuar?"
        confirmLabel="Reiniciar"
        destructive
        onConfirm={a.confirmReset}
      />

      <ConfirmDialog
        open={a.deleteOpen}
        onOpenChange={a.setDeleteOpen}
        title={`Eliminar pago de ${formatCurrencyWithCode(Number(p.amount), currency)}`}
        description={`Esta acción es irreversible. El saldo y estado de la factura se recalcularán automáticamente.${a.reconciledMsg}`}
        confirmLabel="Eliminar pago"
        destructive
        onConfirm={a.confirmDelete}
      />


    </div>
  );
}
