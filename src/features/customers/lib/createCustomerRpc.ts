/**
 * Contrato tipado local para el RPC `create_customer_with_prospect_link`
 * agregado en la migración `0155_create_customer_with_prospect_link.sql`.
 *
 * Mantiene `src/integrations/supabase/types.ts` sin ediciones manuales.
 */
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables, TablesInsert } from "@/integrations/supabase/types";

interface CustomerRpcClient {
  rpc: (
    fn: "create_customer_with_prospect_link",
    args: { p_customer: Json; p_prospect_id: string | null },
  ) => PromiseLike<{ data: Tables<"customers"> | null; error: unknown }>;
}

export async function callCreateCustomerWithProspectLinkRpc(
  customer: TablesInsert<"customers">,
  prospectId: string | null | undefined,
): Promise<Tables<"customers">> {
  const client = supabase as unknown as CustomerRpcClient;
  const { data, error } = await client.rpc("create_customer_with_prospect_link", {
    p_customer: customer as unknown as Json,
    p_prospect_id: prospectId ?? null,
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo crear el cliente");
  return data;
}
