import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invoiceKeys } from "../../lib/queryKeys";

/**
 * ¿La factura cobra alguna extensión de reserva? Decide si el diálogo de
 * cancelación ofrece liberar la extensión para refacturarla.
 */
export function useInvoiceHasLinkedExtension(invoiceId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...invoiceKeys.detail(invoiceId), "linked-extensions"],
    enabled: enabled && !!invoiceId,
    staleTime: 0,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("booking_extensions")
        .select("id", { count: "exact", head: true })
        .eq("invoice_id", invoiceId);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
}
