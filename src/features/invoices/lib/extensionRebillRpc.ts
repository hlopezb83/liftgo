import { supabase } from "@/integrations/supabase/client";

/**
 * Contrato local de la autorización de refacturación (migración
 * `extension_rebill_authorizations`). Los tipos generados solo incluyen lo que
 * ya existe en la base, así que la RPC se llama por este contrato tipado.
 */
type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
type UntypedRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult>;

export interface ExtensionRebillChoice {
  /** `true`: liberar la extensión al confirmarse la cancelación. */
  authorize: boolean;
  reason: string;
}

/**
 * Registra (o retira) la autorización para liberar las extensiones ligadas a
 * la factura cuando su cancelación quede confirmada. La base revalida rol,
 * empresa y que la factura tenga una extensión ligada.
 */
export async function setExtensionRebillAuthorization(
  invoiceId: string,
  choice: ExtensionRebillChoice,
): Promise<void> {
  const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;
  const { error } = await rpc("set_extension_rebill_authorization", {
    p_invoice_id: invoiceId,
    p_authorize: choice.authorize,
    p_reason: choice.authorize ? choice.reason.trim() : null,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}
