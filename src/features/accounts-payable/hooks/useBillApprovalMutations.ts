import { cashFlowProjectionQueries } from "@/features/cash-flow";
import { incomeStatementKeys } from "@/features/reports";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { callRpc } from "@/lib/rpc";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
import { billApprovalQueries } from "./useBillApprovalHistory";
import { exportablePayableQueries } from "./useExportablePayables";
import { supplierBillKeys } from "./useSupplierBills";

// R-M2: al aprobar/rechazar una factura debemos invalidar el pool de pagos
// exportables (`useExportablePayables`) para que la lista "Exportar pagos"
// refleje el nuevo estado sin requerir F5.
const invalidationKeys = (billId: string) => [
  supplierBillKeys.all,
  supplierBillKeys.detail(billId),
  exportablePayableQueries.keys.all,
  ["accounts_payable_kpis"] as const,
  ["dashboard-financial-kpis"] as const,
  // M-12: antes invalidaba la key muerta ["cash-flow"]; la proyección real
  // vive bajo la raíz "cash_flow_projection" (cash-flow/lib/queryKeys).
  cashFlowProjectionQueries.keys.all,
  incomeStatementKeys.all,
  billApprovalQueries.list({ billId }).queryKey,
];

export function useApproveSupplierBill(opts?: {
  /** Bloqueo de negocio del backend (segregación de funciones: auto-aprobación). */
  onBusinessBlock?: (block: BusinessBlock) => void;
}) {
  return useEntityMutation({
    mutationFn: async ({ billId, notes }: { billId: string; notes?: string }) =>
      callRpc<null>("approve_supplier_bill", { p_bill_id: billId, p_notes: notes ?? null }),
    invalidateKeysFn: (_d, vars) => invalidationKeys(vars.billId),
    successMsg: "Factura aprobada",
    errorTitle: "No se pudo aprobar la factura",
    ...(opts?.onBusinessBlock
      ? { onBusinessBlock: (block: BusinessBlock) => opts.onBusinessBlock?.(block) }
      : {}),
  });
}

export function useRejectSupplierBill() {
  return useEntityMutation({
    mutationFn: async ({ billId, notes }: { billId: string; notes: string }) =>
      callRpc<null>("reject_supplier_bill", { p_bill_id: billId, p_notes: notes }),
    invalidateKeysFn: (_d, vars) => invalidationKeys(vars.billId),
    successMsg: "Factura rechazada",
    errorTitle: "No se pudo rechazar la factura",
  });
}

export function useRequestBillReapproval() {
  return useEntityMutation({
    mutationFn: async ({ billId, notes }: { billId: string; notes?: string }) =>
      callRpc<null>("request_bill_reapproval", { p_bill_id: billId, p_notes: notes ?? null }),
    invalidateKeysFn: (_d, vars) => invalidationKeys(vars.billId),
    successMsg: "Reaprobación solicitada",
    errorTitle: "No se pudo solicitar reaprobación",
  });
}
