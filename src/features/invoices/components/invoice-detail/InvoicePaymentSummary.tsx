import { useMemo } from "react";
import { DataTableV2, useLiftgoTable } from "@/components/dataTable/v2";
import { WarnIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useReconciliationStatusMap } from "@/features/bank-reconciliation";
import type { Tables } from "@/integrations/supabase/types";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { usePaymentHistoryColumns } from "../../hooks/usePaymentHistoryColumns";
import { canStampPaymentRep } from "../../lib/canStampPaymentRep";
import { CancelRepDialog } from "./CancelRepDialog";
import { EditPaymentDialog } from "./EditPaymentDialog";

type Payment = Tables<"payments">;

interface Props {
  totalPaid: number;
  balance: number;
  payments: Payment[];
  /** Si la factura padre es PPD timbrada (muestra capacidades REP). */
  ppdStamped?: boolean;
  /** Permitir Timbrar/Cancelar REP (false si la factura padre está cancelada). */
  allowRepMutations?: boolean;
  creditedAmount?: number;
  currency?: string;
  exchangeRate?: number | string | null;
}

function countPendingReps(payments: Payment[]): number {
  return payments.filter(canStampPaymentRep).length;
}

function PaymentSummaryCard({
  totalPaid,
  balance,
  creditedAmount,
  pendingReps,
  currency,
}: {
  totalPaid: number;
  balance: number;
  creditedAmount: number;
  pendingReps: number;
  currency: string;
}) {
  return (
    <Card>
      <CardContent className="py-4">
        <div className={`grid gap-4 ${creditedAmount > 0 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <div>
            <p className="text-sm text-muted-foreground">Total Pagado</p>
            <p className="text-lg font-bold tabular-nums text-success">{formatCurrencyWithCode(totalPaid, currency)}</p>
          </div>
          {creditedAmount > 0 ? (
            <div>
              <p className="text-sm text-muted-foreground">Notas de Crédito</p>
              <p className="text-lg font-bold tabular-nums text-info-text">−{formatCurrencyWithCode(creditedAmount, currency)}</p>
            </div>
          ) : null}
          <div className="sm:text-right">
            <p className="text-sm text-muted-foreground">Saldo Pendiente</p>
            <p className={`text-lg font-bold tabular-nums ${balance <= 0 ? "text-success" : "text-destructive"}`}>{formatCurrencyWithCode(balance, currency)}</p>
          </div>
        </div>
        {pendingReps > 0 ? (
          <div className="mt-3 flex items-center gap-1.5 rounded-md bg-warning/10 border border-warning/40 p-2 text-xs text-warning-text">
            <WarnIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{pendingReps} {pendingReps === 1 ? "pago" : "pagos"} sin Complemento de pago (REP) timbrado.</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function InvoicePaymentSummary({
  totalPaid, balance, payments, ppdStamped = false, allowRepMutations = ppdStamped, creditedAmount = 0, currency = "MXN", exchangeRate,
}: Props) {
  const paymentIds = useMemo(() => payments.map((p) => p.id), [payments]);
  const { data: reconciliationMap } = useReconciliationStatusMap({ paymentIds });
  const { columns, canWrite, editingPayment, setEditingPayment, cancelRepPaymentId, setCancelRepPaymentId } = usePaymentHistoryColumns(ppdStamped, allowRepMutations, reconciliationMap, true);

  const table = useLiftgoTable<Payment>({
    data: payments,
    columns,
    getRowId: (p) => p.id,
    initialSorting: [{ id: "payment_date", desc: true }],
    paginated: false,
  });

  const selectedRepPayment = payments.find((payment) => payment.id === cancelRepPaymentId);
  const pendingReps = ppdStamped ? countPendingReps(payments) : 0;
  const showSummary = totalPaid > 0 || creditedAmount > 0;

  return (
    <>
      {showSummary ? (
        <PaymentSummaryCard
          totalPaid={totalPaid}
          balance={balance}
          creditedAmount={creditedAmount}
          pendingReps={pendingReps}
          currency={currency}
        />
      ) : null}

      {payments.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Historial de Pagos</CardTitle></CardHeader>
          <CardContent className="p-0">
            <DataTableV2 table={table} emptyMessage="Sin pagos registrados" />
          </CardContent>
        </Card>
      ) : null}

      {canWrite && editingPayment ? (
        <EditPaymentDialog
          open={true}
          onOpenChange={(open) => { if (!open) setEditingPayment(null); }}
          payment={editingPayment}
          balance={balance}
          invoiceCurrency={currency}
          invoiceExchangeRate={exchangeRate}
        />
      ) : null}

      {canWrite && (
        <CancelRepDialog
          open={cancelRepPaymentId !== null}
          onOpenChange={(open) => { if (!open) setCancelRepPaymentId(null); }}
          paymentId={cancelRepPaymentId}
          paymentLabel={selectedRepPayment ? `Pago del ${formatDateMty(selectedRepPayment.payment_date)} · ${formatCurrencyWithCode(Number(selectedRepPayment.amount), selectedRepPayment.currency ?? currency)}` : undefined}
        />
      )}
    </>
  );
}
