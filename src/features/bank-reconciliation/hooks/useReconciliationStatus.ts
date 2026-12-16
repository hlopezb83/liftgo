import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";

export interface ReconciliationStatus {
  matched_at: string;
  bank_account_name: string;
  bank_last4: string | null;
}

async function fetchReconciliationStatus(
  paymentId: string | null,
  supplierPaymentId: string | null,
): Promise<ReconciliationStatus | null> {
  const col = paymentId ? "matched_payment_id" : "matched_supplier_payment_id";
  const id = paymentId ?? supplierPaymentId;
  const { data, error } = await supabase
    .from("bank_statement_lines")
    .select("matched_at, bank_accounts(name, last4)")
    .eq(col, id as string)
    .eq("status", "matched")
    .order("matched_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data?.matched_at) return null;
  const acct = data.bank_accounts as { name?: string; last4?: string | null } | null;
  return {
    matched_at: data.matched_at,
    bank_account_name: acct?.name ?? "Cuenta",
    bank_last4: acct?.last4 ?? null,
  };
}

export const reconciliationStatusQueries = defineEntityQueries<
  "reconciliation_status",
  ReconciliationStatus | null,
  never
>("reconciliation_status", {
  staleTime: 30_000,
  list: (filter) => async () => {
    const paymentId = (filter?.paymentId as string | null | undefined) ?? null;
    const supplierPaymentId = (filter?.supplierPaymentId as string | null | undefined) ?? null;
    if (!paymentId && !supplierPaymentId) return null;
    return fetchReconciliationStatus(paymentId, supplierPaymentId);
  },
});

/** Query key para el estado de conciliación de un pago (CxC o CxP). */
export const reconciliationStatusKey = (params: {
  paymentId?: string | null;
  supplierPaymentId?: string | null;
}) =>
  reconciliationStatusQueries.list({
    paymentId: params.paymentId ?? null,
    supplierPaymentId: params.supplierPaymentId ?? null,
  }).queryKey;

/**
 * Devuelve el estado de conciliación de un pago (CxC o CxP).
 * Pasa exactamente uno de paymentId / supplierPaymentId.
 */
export function useReconciliationStatus(params: {
  paymentId?: string | null;
  supplierPaymentId?: string | null;
  enabled?: boolean;
}) {
  const { paymentId, supplierPaymentId, enabled: enabledOverride = true } = params;
  const enabled = enabledOverride && Boolean(paymentId ?? supplierPaymentId);

  return useQuery({
    ...reconciliationStatusQueries.list({
      paymentId: paymentId ?? null,
      supplierPaymentId: supplierPaymentId ?? null,
    }),
    enabled,
  });
}

export function useReconciliationStatusMap(params: {
  paymentIds?: ReadonlyArray<string>;
  supplierPaymentIds?: ReadonlyArray<string>;
}) {
  const paymentIds = params.paymentIds;
  const supplierPaymentIds = params.supplierPaymentIds;
  const isPayment = Boolean(paymentIds && paymentIds.length > 0);
  const rawIds = isPayment ? (paymentIds ?? []) : (supplierPaymentIds ?? []);
  const ids = [...new Set(rawIds)].sort();
  const col = isPayment ? "matched_payment_id" : "matched_supplier_payment_id";

  return useQuery({
    queryKey: ["reconciliation_status", "batch", col, ids] as const,
    staleTime: 30_000,
    enabled: ids.length > 0,
    queryFn: async () => {
      const map = new Map<string, ReconciliationStatus>();
      if (ids.length === 0) return map;
      const { data, error } = await supabase
        .from("bank_statement_lines")
        .select(
          "matched_payment_id, matched_supplier_payment_id, matched_at, bank_accounts(name, last4)",
        )
        .in(col, ids)
        .eq("status", "matched")
        .order("matched_at", { ascending: false });
      if (error) throw error;
      for (const row of data ?? []) {
        const key = isPayment
          ? row.matched_payment_id
          : row.matched_supplier_payment_id;
        if (!key || !row.matched_at || map.has(key)) continue;
        const acct = row.bank_accounts as { name?: string; last4?: string | null } | null;
        map.set(key, {
          matched_at: row.matched_at,
          bank_account_name: acct?.name ?? "Cuenta",
          bank_last4: acct?.last4 ?? null,
        });
      }
      return map;
    },
  });
}
