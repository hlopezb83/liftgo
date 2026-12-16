import { supabase } from "@/integrations/supabase/client";
import { typedRpc } from "@/lib/rpc";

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
  const { error } = await typedRpc(supabase, "set_extension_rebill_authorization", {
    p_invoice_id: invoiceId,
    p_authorize: choice.authorize,
    p_reason: choice.authorize ? choice.reason.trim() : null,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}
