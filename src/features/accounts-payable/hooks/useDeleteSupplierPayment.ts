import { reconciliationStatusKey } from "@/features/bank-reconciliation";
import { bankLineKeys } from "@/features/bank-reconciliation";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import { cashFlowProjectionKeys } from "@/lib/query/entityKeys";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
import { assertRowsAffected } from "@/lib/supabase/assertRowsAffected";
import { exportablePayableQueries } from "./useExportablePayables";
import { PAYMENT_BATCHES_QK } from "./usePaymentBatches";
import { supplierBillKeys } from "./useSupplierBills";

interface DeleteSupplierPaymentInput {
  paymentId: string;
  billId: string;
}

/**
 * Elimina físicamente un pago de proveedor. El trigger
 * `trg_sp_recalc_aiud` recalcula automáticamente el saldo y estado de
 * la factura, y el FK `matched_supplier_payment_id` (ON DELETE SET NULL)
 * desvincula cualquier línea bancaria conciliada.
 *
 * La autoridad es la base de datos: `trg_guard_supplier_payment_delete`
 * rechaza el borrado si el REP fiscal ya fue recibido, si la factura de
 * proveedor está cancelada o si quien borra no es administrador. Cuando eso
 * ocurre (estado obsoleto en pantalla o carrera), el rechazo se entrega como
 * bloqueo explicable en vez de un toast técnico.
 */
export function useDeleteSupplierPayment(opts?: { onBusinessBlock?: (block: BusinessBlock) => void }) {
  return useEntityMutation({
    mutationFn: async ({ paymentId }: DeleteSupplierPaymentInput) => {
      const { data, error } = await supabase
        .from("supplier_payments")
        .delete()
        .eq("id", paymentId)
        .select("id");
      if (error) throw error;
      assertRowsAffected(data, "Eliminar pago a proveedor");
      return paymentId;
    },
    invalidateKeysFn: (paymentId, vars) => [
      supplierBillKeys.all,
      supplierBillKeys.detail(vars.billId),
      ["accounts_payable_kpis"],
      exportablePayableQueries.keys.all,
      cashFlowProjectionKeys.all,
      PAYMENT_BATCHES_QK,
      ["dashboard-financial-kpis"],
      operationSummaryKeys.cashFlow.all,
      ["reconciliation_status"],
      reconciliationStatusKey({ supplierPaymentId: paymentId }),
      bankLineKeys.all,
    ],
    successMsg: "Pago eliminado",
    errorTitle: "No se pudo eliminar el pago",
    onBusinessBlock: opts?.onBusinessBlock ? (block) => opts.onBusinessBlock?.(block) : undefined,
  });
}
