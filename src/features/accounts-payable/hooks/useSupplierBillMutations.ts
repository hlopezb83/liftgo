import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { cashFlowProjectionKeys, incomeStatementKeys } from "@/lib/query/entityKeys";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import { callRpc } from "@/lib/rpc";
import { assertRowsAffected } from "@/lib/supabase/assertRowsAffected";
import { notifySuccess } from "@/lib/ui/appFeedback";
import { exportablePayableQueries } from "./useExportablePayables";
import { supplierBillKeys } from "./useSupplierBills";

type Insert = Database["public"]["Tables"]["supplier_bills"]["Insert"];
type Update = Database["public"]["Tables"]["supplier_bills"]["Update"];

// Multi-organización: organization_id lo resuelve la base, el cliente no lo envía.
export type SupplierBillInput = Omit<Insert, "bill_number" | "balance" | "status" | "organization_id"> & {
  status?: Insert["status"];
};

async function nextBillNumber(): Promise<string> {
  return callRpc<string>("next_supplier_bill_number");
}

const SUPPLIER_BILL_FINANCIAL_KEYS = [
  supplierBillKeys.all,
  exportablePayableQueries.keys.all,
  incomeStatementKeys.all,
  cashFlowProjectionKeys.all,
  operationSummaryKeys.dashboardFinancialKpis.all,
  operationSummaryKeys.cashFlow.all,
] as const;

export function useCreateSupplierBill() {
  return useEntityMutation<SupplierBillInput, { id: string; bill_number: string }>({
    mutationFn: async (input) => {
      const bill_number = await nextBillNumber();
      // A3/N5: el alta nunca envía status — un status terminal (paid/cancelled)
      // era coercionado silenciosamente por la DB a pendiente. Que aplique el
      // default del servidor y el flujo normal de pagos.
      const { status: _status, ...rest } = input;
      const { data, error } = await supabase
        .from("supplier_bills")
        .insert({ ...rest, bill_number } as Insert)
        .select("id, bill_number")
        .single();
      if (error) throw error;
      return data;
    },
    invalidateKeys: [...SUPPLIER_BILL_FINANCIAL_KEYS],
    errorTitle: "No se pudo registrar la factura",
    onSuccess: (row) => {
      notifySuccess("Factura registrada", { description: row.bill_number });
    },
  });
}

export type SupplierBillUpdateInput = Omit<Update, "id" | "bill_number" | "balance" | "status" | "created_at" | "updated_at">;

export function useUpdateSupplierBill() {
  return useEntityMutation<{ id: string; patch: SupplierBillUpdateInput & { total: number } }, string>({
    mutationFn: async ({ id, patch }) => {
      // BL-21: el balance lo recalcula el trigger trg_supplier_bill_recalc_on_total
      // en el servidor a partir de los pagos existentes. No enviar balance desde el cliente.
      return callRpc<string>("update_supplier_bill_details", {
        p_bill_id: id,
        p_patch: patch,
      });
    },
    invalidateKeys: [...SUPPLIER_BILL_FINANCIAL_KEYS],
    successMsg: "Factura actualizada",
    errorTitle: "No se pudo actualizar la factura",
  });
}

async function assertNoCompletedPayments(billId: string): Promise<void> {
  const { count, error } = await supabase
    .from("supplier_payments")
    .select("id", { count: "exact", head: true })
    .eq("bill_id", billId);
  if (error) throw error;
  if ((count ?? 0) > 0) {
    throw new Error("La factura tiene pagos registrados. Reversa los pagos antes de eliminar o cancelar.");
  }
}

export function useDeleteSupplierBill() {
  return useEntityMutation<string, string>({
    mutationFn: async (id) => {
      await assertNoCompletedPayments(id);
      const { data, error } = await supabase.from("supplier_bills").delete().eq("id", id).select("id");
      if (error) throw error;
      assertRowsAffected(data, "Eliminar factura de proveedor");
      return id;
    },
    invalidateKeys: [...SUPPLIER_BILL_FINANCIAL_KEYS],
    successMsg: "Factura eliminada",
    errorTitle: "No se pudo eliminar la factura",
  });
}

export function useCancelSupplierBill() {
  return useEntityMutation<{ id: string; reason?: string }, string>({
    mutationFn: async ({ id, reason }) => {
      await assertNoCompletedPayments(id);
      const trimmedReason = reason?.trim();
      const { data, error } = await supabase
        .from("supplier_bills")
        .update({
          status: "cancelled",
          ...(trimmedReason ? { notes: trimmedReason } : {}),
        })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      assertRowsAffected(data, "Cancelar factura de proveedor");
      return id;
    },
    invalidateKeys: [...SUPPLIER_BILL_FINANCIAL_KEYS],
    successMsg: "Registro de factura de proveedor cancelado",
    errorTitle: "No se pudo cancelar el registro de factura",
  });
}

