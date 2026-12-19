import { useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { cashFlowProjectionKeys, reportKeys } from "@/lib/query/entityKeys";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
// FIX-R3-05: los reportes de ingresos/utilidad dependen de los pagos.
import { invoiceKeys, paymentKeys } from "../lib/queryKeys";

// P3-10.3: los KPIs financieros del dashboard (overdue_total, DSO) dependen
// directamente de los pagos. Invalidarlos al crear/editar pago evita valores
// stale por hasta 30 s.
const DASHBOARD_FINANCIAL_KPIS_KEY: readonly unknown[] = ["dashboard-financial-kpis"];

export type Payment = Tables<"payments">;

// v7.216.0 (C6): columnas explícitas.
const PAYMENT_COLUMNS: string = 
  "id, invoice_id, amount, currency, exchange_rate, payment_date, payment_method, payment_form_sat, " +
  "reference_number, installment_number, prior_balance, notes, created_by, created_at, " +
  "rep_number, rep_folio, rep_facturapi_id, rep_cfdi_uuid, rep_cfdi_status, rep_pdf_url, rep_xml_url, " +
  // FIX R4-04: columnas rep_cancellation_* necesarias para mostrar la
  // cancelación REP en proceso y habilitar "Consultar estado SAT".
  "rep_error_message, rep_cancelled_at, rep_cancellation_status, rep_cancellation_motive, rep_cancellation_reason, " +
  "e2e_scope, is_e2e";

const paymentQueries = defineEntityQueries<"payments", Payment[], never>("payments", {
  list: (filter) => async () => {
    const invoiceId = filter?.invoiceId as string | undefined;
    let q = supabase
      .from("payments")
      .select(PAYMENT_COLUMNS)
      .order("payment_date", { ascending: false });
    if (invoiceId) q = q.eq("invoice_id", invoiceId);
    const { data, error } = await q.returns<Payment[]>();
    if (error) throw error;
    return data;
  },
});

export function usePayments(invoiceId: string | undefined) {
  return useQuery({
    ...paymentQueries.list({ invoiceId: invoiceId ?? null }),
    enabled: !!invoiceId,
  });
}

// R-arq DIFF 2: el status de la factura lo recalcula el trigger
// `sync_invoice_status_from_payments_trg` en la misma transacción del
// INSERT/UPDATE/DELETE de `payments` (con SELECT ... FOR UPDATE y misma
// guarda cancelled/draft). Eliminado el SELECT→UPDATE cliente que
// generaba una race entre dos sesiones y podía pisar el resultado del trigger.
export interface UseCreatePaymentOptions {
  onBusinessBlock?: (block: BusinessBlock, error: Error) => void;
}

export function useCreatePayment(opts?: UseCreatePaymentOptions) {
  return useEntityMutation({
    mutationFn: async (payment: TablesInsert<"payments">) => {
      const { data, error } = await supabase
        .from("payments")
        .insert(payment)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    // M-12: los pagos mueven la proyección de flujo de caja — invalidarla.
    invalidateKeys: [paymentKeys.all, invoiceKeys.all, DASHBOARD_FINANCIAL_KPIS_KEY, reportKeys.all, cashFlowProjectionKeys.all],
    errorTitle: "Error al registrar pago",
    onBusinessBlock: opts?.onBusinessBlock
      ? (block, error) => opts.onBusinessBlock?.(block, error)
      : undefined,
  });
}

export function useUpdatePayment() {
  return useEntityMutation({
    mutationFn: async ({ id, ...fields }: { id: string; invoice_id: string } & Partial<Omit<Payment, "id" | "created_at" | "invoice_id">>) => {
      const { data, error } = await supabase
        .from("payments")
        .update(fields)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    // M-12: los pagos mueven la proyección de flujo de caja — invalidarla.
    invalidateKeys: [paymentKeys.all, invoiceKeys.all, DASHBOARD_FINANCIAL_KPIS_KEY, reportKeys.all, cashFlowProjectionKeys.all],
    errorTitle: "Error al actualizar pago",
  });
}
